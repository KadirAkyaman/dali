use crate::db::DbState;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiConversation {
    pub id: String,
    pub title: String,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub summary_message_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiStoredMessage {
    pub id: String,
    pub conversation_id: String,
    pub role: String,
    pub content: String,
    pub created_at: String,
    #[serde(default)]
    pub sources: Vec<AiSearchResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiIndexDocument {
    pub id: String,
    pub source_type: String,
    pub source_id: String,
    #[serde(default)]
    pub chunk_index: u32,
    pub title: String,
    pub content: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiSearchResult {
    pub id: String,
    pub source_type: String,
    pub source_id: String,
    pub title: String,
    pub content: String,
    pub score: f64,
    #[serde(default)]
    pub semantic_search: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiSearchResponse {
    pub results: Vec<AiSearchResult>,
    pub semantic_search: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiMemory {
    pub id: String,
    pub content: String,
    pub source: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AiBackupState {
    #[serde(default)]
    pub conversations: Vec<AiConversation>,
    #[serde(default)]
    pub messages: Vec<AiStoredMessage>,
    #[serde(default)]
    pub memories: Vec<AiMemory>,
}

fn validate_local_ollama_endpoint(endpoint: &str) -> Result<String, String> {
    let endpoint = endpoint.trim().trim_end_matches('/');
    let parsed =
        url::Url::parse(endpoint).map_err(|_| "Ollama adresi geçerli değil.".to_string())?;
    if !parsed.username().is_empty()
        || parsed.password().is_some()
        || parsed.query().is_some()
        || parsed.fragment().is_some()
    {
        return Err("Güvenlik: Yerel Ollama adresinde kimlik bilgisi veya ek URL parametresi kullanılamaz.".to_string());
    }
    let is_loopback = parsed.scheme() == "http"
        && matches!(
            parsed.host_str(),
            Some("localhost") | Some("127.0.0.1") | Some("::1")
        );
    if !is_loopback {
        return Err("Hafıza ve arama yalnızca yerel Ollama servisini kullanır.".to_string());
    }
    Ok(endpoint.to_string())
}

async fn ollama_embeddings(
    endpoint: &str,
    model: &str,
    input: &[String],
    keep_alive: &str,
) -> Result<Vec<Vec<f32>>, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "Yerel embedding HTTP istemcisi başlatılamadı.".to_string())?;
    let response = client
        .post(format!("{endpoint}/api/embed"))
        .json(&serde_json::json!({ "model": model, "input": input, "keep_alive": keep_alive }))
        .send()
        .await
        .map_err(|_| "Yerel embedding modeline bağlanılamadı. Ollama'nın çalıştığını kontrol et.".to_string())?
        .error_for_status()
        .map_err(|e| format!("Embedding isteği başarısız (HTTP {}). Model kurulumunu kontrol et.", e.status().map_or("bilinmiyor".to_string(), |status| status.as_u16().to_string())))?;
    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|_| "Embedding yanıtı beklenen biçimde değil.".to_string())?;
    let vectors = data["embeddings"]
        .as_array()
        .ok_or_else(|| "Ollama embedding yanıtı beklenen biçimde değil.".to_string())?
        .iter()
        .map(|vector| {
            vector
                .as_array()
                .ok_or_else(|| "Embedding vektörü okunamadı.".to_string())?
                .iter()
                .map(|value| {
                    value
                        .as_f64()
                        .map(|number| number as f32)
                        .ok_or_else(|| "Embedding değeri sayısal değil.".to_string())
                })
                .collect::<Result<Vec<_>, _>>()
        })
        .collect::<Result<Vec<_>, _>>()?;
    if vectors.len() != input.len() {
        return Err("Embedding modeli tüm kayıtlar için vektör üretmedi.".to_string());
    }
    let dimension = vectors.first().map_or(0, Vec::len);
    if dimension == 0 || vectors.iter().any(|vector| vector.len() != dimension) {
        return Err("Embedding modeli boş veya tutarsız boyutta vektör üretti.".to_string());
    }
    Ok(vectors)
}

#[tauri::command]
pub async fn ai_reindex_documents(
    state: State<'_, DbState>,
    endpoint: String,
    embedding_model: String,
    documents: Vec<AiIndexDocument>,
) -> Result<usize, String> {
    let endpoint = validate_local_ollama_endpoint(&endpoint)?;
    if embedding_model.trim().is_empty() {
        return Err("Embedding model adı boş olamaz.".to_string());
    }
    if documents.len() > 10_000 {
        return Err("Tek seferde en fazla 10.000 metin parçası indekslenebilir.".to_string());
    }
    let mut document_keys = HashSet::with_capacity(documents.len());
    for document in &documents {
        if document.source_type == "memories" {
            return Err("Dali veri dizinine hafıza kayıtları ayrı kanaldan eklenmelidir.".to_string());
        }
        if !document_keys.insert((document.source_type.clone(), document_storage_id(document))) {
            return Err("Dali veri dizininde yinelenen kaynak parçası var.".to_string());
        }
        if document.content.len() > 100_000 {
            return Err("Bir kayıt 100 KB sınırını aşıyor.".to_string());
        }
    }

    // Read existing embeddings and recompute only documents whose searchable
    // content changed. Timestamp-only updates reuse the existing vector.
    let existing: HashMap<(String, String), (String, String, String, String, String, String)> = {
        let conn = state.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn.prepare(
            "SELECT source_type, source_id, id, title, content, updated_at, embedding_json, embedding_model
             FROM ai_documents WHERE source_type != 'memories'",
        ).map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], |row| Ok((
            (row.get::<_, String>(0)?, row.get::<_, String>(1)?),
            (row.get::<_, String>(2)?, row.get::<_, String>(3)?, row.get::<_, String>(4)?, row.get::<_, String>(5)?, row.get::<_, String>(6)?, row.get::<_, String>(7)?),
        ))).map_err(|e| e.to_string())?;
        rows.collect::<Result<HashMap<_, _>, _>>().map_err(|e| e.to_string())?
    };

    let changed: Vec<AiIndexDocument> = documents.iter().filter(|document| {
        existing.get(&(document.source_type.clone(), document_storage_id(document)))
            .map_or(true, |(_, title, content, _, _, indexed_model)| {
                title != &document.title || content != &document.content || indexed_model != &embedding_model
            })
    }).cloned().collect();

    let mut new_embeddings: HashMap<(String, String), String> = HashMap::new();
    let batches = changed.chunks(16);
    let batch_count = batches.len();
    for (batch_index, batch) in batches.enumerate() {
        let inputs: Vec<String> = batch
            .iter()
            .map(|doc| format!("{}\n{}", doc.title, doc.content))
            .collect();
        let keep_alive = if batch_index + 1 == batch_count { "0" } else { "2m" };
        let embeddings = ollama_embeddings(&endpoint, &embedding_model, &inputs, keep_alive).await?;
        for (document, embedding) in batch.iter().zip(embeddings) {
            new_embeddings.insert(
                (document.source_type.clone(), document_storage_id(document)),
                serde_json::to_string(&embedding).map_err(|e| e.to_string())?,
            );
        }
    }

    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    {
        let mut stmt = tx.prepare("DELETE FROM ai_documents WHERE source_type=?1 AND source_id=?2")
            .map_err(|e| e.to_string())?;
        for (source_type, source_id) in existing.keys() {
            if !document_keys.contains(&(source_type.clone(), source_id.clone())) {
                stmt.execute(params![source_type, source_id]).map_err(|e| e.to_string())?;
            }
        }
    }
    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO ai_documents
                 (id, source_type, source_id, source_ref, chunk_index, title, content, updated_at, embedding_json, embedding_model)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
                 ON CONFLICT(source_type, source_id) DO UPDATE SET
                   id=excluded.id, source_ref=excluded.source_ref, chunk_index=excluded.chunk_index,
                   title=excluded.title, content=excluded.content,
                   updated_at=excluded.updated_at, embedding_json=excluded.embedding_json,
                   embedding_model=excluded.embedding_model",
            )
            .map_err(|e| e.to_string())?;
        for document in &documents {
            let storage_id = document_storage_id(document);
            let key = (document.source_type.clone(), storage_id.clone());
            let embedding = new_embeddings.get(&key)
                .or_else(|| existing.get(&key).map(|row| &row.4))
                .ok_or_else(|| "Yeni kayıt için embedding üretilemedi.".to_string())?;
            stmt.execute(params![
                document.id,
                document.source_type,
                storage_id,
                document.source_id,
                document.chunk_index,
                document.title,
                document.content,
                document.updated_at,
                embedding,
                embedding_model,
            ])
            .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(documents.iter().map(|document| (document.source_type.as_str(), document.source_id.as_str())).collect::<HashSet<_>>().len())
}

fn document_storage_id(document: &AiIndexDocument) -> String {
    format!("{}#chunk:{}", document.source_id, document.chunk_index)
}

#[tauri::command]
pub fn ai_list_memories(state: State<'_, DbState>) -> Result<Vec<AiMemory>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT id, content, source, created_at, updated_at FROM ai_memories ORDER BY updated_at DESC"
    ).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(AiMemory {
                id: row.get(0)?,
                content: row.get(1)?,
                source: row.get(2)?,
                created_at: row.get(3)?,
                updated_at: row.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn ai_save_memory(state: State<'_, DbState>, memory: AiMemory) -> Result<(), String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    save_memory_record(&mut conn, &memory)
}

fn validate_memory_content(content: &str) -> Result<&str, String> {
    let content = content.trim();
    if content.chars().count() < 2 || content.chars().count() > 4_000 {
        return Err("Hafıza kaydı 2–4.000 karakter arasında olmalı.".to_string());
    }
    Ok(content)
}

fn save_memory_record(conn: &mut rusqlite::Connection, memory: &AiMemory) -> Result<(), String> {
    let content = validate_memory_content(&memory.content)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO ai_memories (id, content, source, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET content=excluded.content, source=excluded.source, updated_at=excluded.updated_at",
        params![memory.id, content, memory.source, memory.created_at, memory.updated_at],
    ).map_err(|e| e.to_string())?;
    // Never leave an obsolete semantic copy searchable if re-embedding fails.
    tx.execute(
        "DELETE FROM ai_documents WHERE source_type='memories' AND source_id=?1",
        params![memory.id],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn ai_delete_memory(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    delete_memory_record(&mut conn, &id)
}

fn delete_memory_record(conn: &mut rusqlite::Connection, id: &str) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM ai_memories WHERE id=?1", params![id])
        .map_err(|e| e.to_string())?;
    tx.execute(
        "DELETE FROM ai_documents WHERE source_type='memories' AND source_id=?1",
        params![id],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn ai_index_memory(
    state: State<'_, DbState>,
    endpoint: String,
    embedding_model: String,
    memory: AiMemory,
) -> Result<(), String> {
    let endpoint = validate_local_ollama_endpoint(&endpoint)?;
    let input = format!("Kullanıcı hafızası\n{}", memory.content);
    let embeddings = ollama_embeddings(&endpoint, &embedding_model, &[input], "0").await?;
    let embedding = serde_json::to_string(
        embeddings
            .first()
            .ok_or_else(|| "Hafıza için embedding üretilemedi.".to_string())?,
    )
    .map_err(|e| e.to_string())?;
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO ai_documents (id, source_type, source_id, title, content, updated_at, embedding_json, embedding_model)
         VALUES (?1, 'memories', ?1, 'Kullanıcı hafızası', ?2, ?3, ?4, ?5)
         ON CONFLICT(source_type, source_id) DO UPDATE SET content=excluded.content, updated_at=excluded.updated_at, embedding_json=excluded.embedding_json, embedding_model=excluded.embedding_model",
        params![memory.id, memory.content, memory.updated_at, embedding, embedding_model],
    ).map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn ai_reindex_memories(
    state: State<'_, DbState>,
    endpoint: String,
    embedding_model: String,
) -> Result<usize, String> {
    let endpoint = validate_local_ollama_endpoint(&endpoint)?;
    let memories = {
        let conn = state.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn.prepare("SELECT id,content,source,created_at,updated_at FROM ai_memories ORDER BY id")
            .map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], |row| Ok(AiMemory {
            id: row.get(0)?, content: row.get(1)?, source: row.get(2)?,
            created_at: row.get(3)?, updated_at: row.get(4)?,
        })).map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?
    };
    let mut indexed = Vec::with_capacity(memories.len());
    let batches = memories.chunks(16);
    let batch_count = batches.len();
    for (batch_index, batch) in batches.enumerate() {
        let inputs: Vec<String> = batch.iter().map(|item| format!("Kullanıcı hafızası\n{}", item.content)).collect();
        let keep_alive = if batch_index + 1 == batch_count { "0" } else { "2m" };
        let vectors = ollama_embeddings(&endpoint, &embedding_model, &inputs, keep_alive).await?;
        for (memory, vector) in batch.iter().zip(vectors) {
            indexed.push((memory, serde_json::to_string(&vector).map_err(|e| e.to_string())?));
        }
    }
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM ai_documents WHERE source_type='memories'", []).map_err(|e| e.to_string())?;
    {
        let mut stmt = tx.prepare(
            "INSERT INTO ai_documents (id,source_type,source_id,title,content,updated_at,embedding_json,embedding_model)
             VALUES (?1,'memories',?1,'Kullanıcı hafızası',?2,?3,?4,?5)"
        ).map_err(|e| e.to_string())?;
        for (memory, embedding) in &indexed {
            stmt.execute(params![memory.id, memory.content, memory.updated_at, embedding, embedding_model]).map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(indexed.len())
}

#[tauri::command]
pub fn ai_import_backup_state(
    state: State<'_, DbState>,
    backup: AiBackupState,
) -> Result<(), String> {
    const MAX_TEXT_BYTES: usize = 256 * 1024 * 1024;
    if backup.conversations.len() > 10_000 || backup.messages.len() > 100_000 || backup.memories.len() > 10_000 {
        return Err("AI yedeği izin verilen kayıt sayısını aşıyor.".to_string());
    }
    let mut payload_bytes = 0usize;
    let mut count_text = |value: &str| {
        payload_bytes = payload_bytes.saturating_add(value.len());
        payload_bytes <= MAX_TEXT_BYTES
    };
    let conversation_ids: HashSet<&str> = backup.conversations.iter().map(|item| item.id.as_str()).collect();
    if conversation_ids.len() != backup.conversations.len() {
        return Err("AI yedeğinde yinelenen sohbet kimliği var.".to_string());
    }
    if backup.conversations.iter().any(|item| {
        item.id.trim().is_empty()
            || item.id.chars().count() > 128
            || item.title.chars().count() > 100
            || item.title.trim().is_empty()
            || item.summary.chars().count() > 12_000
            || item.summary_message_count < 0
            || item.created_at.trim().is_empty()
            || item.created_at.len() > 64
            || item.updated_at.trim().is_empty()
            || item.updated_at.len() > 64
            || !count_text(&item.id)
            || !count_text(&item.title)
            || !count_text(&item.summary)
            || !count_text(&item.created_at)
            || !count_text(&item.updated_at)
    }) {
        return Err("AI yedeğinde geçersiz sohbet özeti veya sohbet bilgisi var.".to_string());
    }
    let mut message_counts: HashMap<&str, i64> = HashMap::new();
    let mut message_ids = HashSet::new();
    for message in &backup.messages {
        if !conversation_ids.contains(message.conversation_id.as_str()) {
            return Err("Bir AI mesajı yedekte bulunmayan bir sohbete bağlı.".to_string());
        }
        if message.id.trim().is_empty()
            || message.id.chars().count() > 128
            || !message_ids.insert(message.id.as_str())
            || message.created_at.trim().is_empty()
            || message.created_at.len() > 64
            || !matches!(message.role.as_str(), "user" | "assistant" | "system")
            || message.content.chars().count() > 200_000
            || message.sources.len() > 12
            || !count_text(&message.id)
            || !count_text(&message.conversation_id)
            || !count_text(&message.created_at)
            || !count_text(&message.content)
        {
            return Err("AI yedeğinde geçersiz veya çok uzun bir mesaj var.".to_string());
        }
        for source in &message.sources {
            if source.id.trim().is_empty()
                || source.id.chars().count() > 256
                || source.source_type.chars().count() > 64
                || source.source_id.chars().count() > 256
                || source.title.chars().count() > 500
                || source.content.chars().count() > 24_000
                || !source.score.is_finite()
                || !(0.0..=1.0).contains(&source.score)
                || !count_text(&source.id)
                || !count_text(&source.source_type)
                || !count_text(&source.source_id)
                || !count_text(&source.title)
                || !count_text(&source.content)
            {
                return Err("AI yedeğinde geçersiz bir kaynak alıntısı var.".to_string());
            }
        }
        *message_counts.entry(message.conversation_id.as_str()).or_default() += 1;
    }
    if backup.conversations.iter().any(|item| item.summary_message_count > *message_counts.get(item.id.as_str()).unwrap_or(&0)) {
        return Err("Sohbet özeti mesaj sayısı yedekle uyuşmuyor.".to_string());
    }
    let mut memory_ids = HashSet::new();
    for item in &backup.memories {
        if item.id.trim().is_empty()
            || item.id.chars().count() > 128
            || !memory_ids.insert(item.id.as_str())
            || item.content.trim().chars().count() < 2
            || item.content.chars().count() > 4_000
            || item.source.chars().count() > 80
            || item.created_at.trim().is_empty()
            || item.created_at.len() > 64
            || item.updated_at.trim().is_empty()
            || item.updated_at.len() > 64
            || !count_text(&item.id)
            || !count_text(&item.content)
            || !count_text(&item.source)
            || !count_text(&item.created_at)
            || !count_text(&item.updated_at)
        {
            return Err("AI yedeğinde geçersiz bir hafıza kaydı var veya içerik boyutu sınırı aşıldı.".to_string());
        }
    }

    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM ai_messages", []).map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM ai_conversations", []).map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM ai_memories", []).map_err(|e| e.to_string())?;
    // Imported app data may differ from this database; discard every stale RAG document.
    tx.execute("DELETE FROM ai_documents", []).map_err(|e| e.to_string())?;

    {
        let mut stmt = tx.prepare("INSERT INTO ai_conversations (id,title,created_at,updated_at,summary,summary_message_count) VALUES (?1,?2,?3,?4,?5,?6)")
            .map_err(|e| e.to_string())?;
        for item in &backup.conversations {
            stmt.execute(params![item.id, item.title, item.created_at, item.updated_at, item.summary, item.summary_message_count]).map_err(|e| e.to_string())?;
        }
    }
    {
        let mut stmt = tx.prepare("INSERT INTO ai_messages (id,conversation_id,role,content,created_at,sources_json) VALUES (?1,?2,?3,?4,?5,?6)")
            .map_err(|e| e.to_string())?;
        for item in &backup.messages {
            let sources = serde_json::to_string(&item.sources).map_err(|e| e.to_string())?;
            stmt.execute(params![item.id, item.conversation_id, item.role, item.content, item.created_at, sources]).map_err(|e| e.to_string())?;
        }
    }
    {
        let mut stmt = tx.prepare("INSERT INTO ai_memories (id,content,source,created_at,updated_at) VALUES (?1,?2,?3,?4,?5)")
            .map_err(|e| e.to_string())?;
        for item in &backup.memories {
            stmt.execute(params![item.id, item.content.trim(), item.source, item.created_at, item.updated_at]).map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
pub struct AiIndexStats {
    document_count: u64,
    source_counts: HashMap<String, u64>,
    text_bytes: u64,
    embedding_bytes: u64,
    stale_embedding_count: u64,
    reindex_required_count: u64,
}

#[tauri::command]
pub fn ai_index_stats(state: State<'_, DbState>, embedding_model: String) -> Result<AiIndexStats, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT source_type, COUNT(DISTINCT CASE WHEN source_ref = '' THEN source_id ELSE source_ref END)
         FROM ai_documents GROUP BY source_type",
    ).map_err(|e| e.to_string())?;
    let source_counts = stmt.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, u64>(1)?)))
        .map_err(|e| e.to_string())?.collect::<Result<HashMap<_, _>, _>>().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT (SELECT COUNT(*) FROM (
                    SELECT 1 FROM ai_documents
                    GROUP BY source_type, CASE WHEN source_ref = '' THEN source_id ELSE source_ref END
                )),
                COALESCE(SUM(COALESCE(length(CAST(title AS BLOB)), 0) + COALESCE(length(CAST(content AS BLOB)), 0)), 0),
                COALESCE(SUM(COALESCE(length(CAST(embedding_json AS BLOB)), 0)), 0),
                COALESCE(SUM(CASE WHEN embedding_model != ?1 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN source_type != 'memories' AND source_ref = '' THEN 1 ELSE 0 END), 0)
         FROM ai_documents",
        [embedding_model],
        |row| Ok(AiIndexStats {
            document_count: row.get(0)?,
            source_counts,
            text_bytes: row.get(1)?,
            embedding_bytes: row.get(2)?,
            stale_embedding_count: row.get(3)?,
            reindex_required_count: row.get(4)?,
        }),
    ).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn ai_clear_search_index(state: State<'_, DbState>) -> Result<usize, String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let count = tx.query_row("SELECT COUNT(*) FROM ai_documents", [], |row| row.get(0))
        .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM ai_documents", []).map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(count)
}

fn turkish_lowercase(text: &str) -> String {
    text.replace('İ', "i").replace('I', "ı").to_lowercase()
}

const SEMANTIC_SCORE_WEIGHT: f64 = 0.75;
const LEXICAL_SCORE_WEIGHT: f64 = 0.25;
const HYBRID_SCORE_CUTOFF: f64 = 0.47;
const LEXICAL_FALLBACK_CUTOFF: f64 = 0.25;

fn lexical_score(query: &str, content: &str) -> f64 {
    const STOP_WORDS: &[&str] = &[
        "acaba", "ama", "bana", "bende", "benim", "bir", "bu", "da", "daha", "de",
        "en", "fakat", "gibi", "hangi", "ile", "için", "mi", "mı", "mu", "mü", "nasıl",
        "ne", "neden", "nerede", "nereye", "olan", "olarak", "şu", "ve", "veya", "ya",
        "yani",
    ];
    let content = turkish_lowercase(content);
    let normalized_query = turkish_lowercase(query);
    let terms: HashSet<String> = normalized_query
        .split(|character: char| !character.is_alphanumeric())
        .filter(|term| term.chars().count() > 1 && !STOP_WORDS.contains(term))
        .map(str::to_string)
        .collect();
    if terms.is_empty() {
        return 0.0;
    }
    let matched = terms
        .iter()
        .filter(|term| content.contains(term.as_str()))
        .count();
    matched as f64 / terms.len() as f64
}

fn cosine_similarity(left: &[f32], right: &[f32]) -> f64 {
    if left.is_empty() || left.len() != right.len() {
        return 0.0;
    }
    let (mut dot, mut left_norm, mut right_norm) = (0.0f64, 0.0f64, 0.0f64);
    for (a, b) in left.iter().zip(right) {
        let (a, b) = (*a as f64, *b as f64);
        dot += a * b;
        left_norm += a * a;
        right_norm += b * b;
    }
    if left_norm == 0.0 || right_norm == 0.0 {
        return 0.0;
    }
    (dot / (left_norm.sqrt() * right_norm.sqrt())).clamp(0.0, 1.0)
}

fn retrieval_score(semantic: Option<f64>, lexical: f64) -> Option<f64> {
    let (score, cutoff) = match semantic {
        Some(semantic) => (
            semantic * SEMANTIC_SCORE_WEIGHT + lexical * LEXICAL_SCORE_WEIGHT,
            HYBRID_SCORE_CUTOFF,
        ),
        None => (lexical, LEXICAL_FALLBACK_CUTOFF),
    };
    (score > cutoff).then_some(score)
}

#[tauri::command]
pub async fn ai_search_context(
    state: State<'_, DbState>,
    endpoint: String,
    embedding_model: String,
    query: String,
    scopes: Vec<String>,
    limit: usize,
) -> Result<AiSearchResponse, String> {
    let endpoint = validate_local_ollama_endpoint(&endpoint)?;
    let query = query.trim();
    if query.is_empty() {
        return Ok(AiSearchResponse {
            results: Vec::new(),
            semantic_search: false,
        });
    }
    const VALID_SCOPES: &[&str] = &[
        "tasks", "projects", "calendar", "notes", "finance", "habits", "routines",
        "focus", "clipboard", "captures", "activity", "memories",
    ];
    let allowed_scopes: HashSet<String> = scopes
        .into_iter()
        .filter(|scope| VALID_SCOPES.contains(&scope.as_str()))
        .collect();
    if allowed_scopes.is_empty() {
        return Ok(AiSearchResponse {
            results: Vec::new(),
            semantic_search: false,
        });
    }
    let query_embedding = ollama_embeddings(&endpoint, &embedding_model, &[query.to_string()], "0")
        .await
        .ok()
        .and_then(|mut vectors| vectors.pop());
    let allowed_scope_values: Vec<String> = allowed_scopes.iter().cloned().collect();
    let scope_placeholders = std::iter::repeat("?")
        .take(allowed_scope_values.len())
        .collect::<Vec<_>>()
        .join(",");
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let sql = format!(
        "SELECT id, source_type,
                CASE WHEN source_ref = '' THEN source_id ELSE source_ref END,
                title, content, embedding_json, embedding_model
         FROM ai_documents WHERE source_type IN ({scope_placeholders})"
    );
    let mut stmt = conn
        .prepare(&sql)
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(allowed_scope_values.iter()), |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, String>(6)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    let mut results = Vec::new();
    let mut semantic_search = false;
    for row in rows {
        let (id, source_type, source_id, title, content, embedding_json, indexed_model) =
            row.map_err(|e| e.to_string())?;
        // Scope selection is a privacy boundary: an empty allow-list must fail
        // closed rather than accidentally exposing every indexed source.
        if !allowed_scopes.contains(&source_type) {
            continue;
        }
        let semantic = if indexed_model == embedding_model {
            query_embedding.as_ref().and_then(|query_vector| {
                serde_json::from_str::<Vec<f32>>(&embedding_json)
                    .ok()
                    .filter(|vector| !vector.is_empty() && vector.len() == query_vector.len())
                    .map(|vector| cosine_similarity(query_vector, &vector))
            })
        } else {
            None
        };
        let used_semantic_search = semantic.is_some();
        if used_semantic_search { semantic_search = true; }
        let lexical = lexical_score(query, &format!("{title}\n{content}"));
        if let Some(score) = retrieval_score(semantic, lexical) {
            results.push((
                score,
                AiSearchResult {
                    id,
                    source_type,
                    source_id,
                    title,
                    content,
                    score,
                    semantic_search: used_semantic_search,
                },
            ));
        }
    }
    results.sort_by(|left, right| right.0.total_cmp(&left.0));
    let mut seen_sources = HashSet::new();
    Ok(AiSearchResponse {
        results: results
            .into_iter()
            .filter(|(_, item)| seen_sources.insert((item.source_type.clone(), item.source_id.clone())))
            .take(limit.clamp(1, 12))
            .map(|(_, item)| item)
            .collect(),
        semantic_search,
    })
}

#[tauri::command]
pub fn ai_list_conversations(state: State<'_, DbState>) -> Result<Vec<AiConversation>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, title, created_at, updated_at, summary, summary_message_count
             FROM ai_conversations ORDER BY updated_at DESC, created_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(AiConversation {
                id: row.get(0)?,
                title: row.get(1)?,
                created_at: row.get(2)?,
                updated_at: row.get(3)?,
                summary: row.get(4)?,
                summary_message_count: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let conversations = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(conversations)
}

#[tauri::command]
pub fn ai_search_conversations(
    state: State<'_, DbState>,
    query: String,
) -> Result<Vec<AiConversation>, String> {
    let query = query.trim();
    if query.chars().count() > 200 {
        return Err("Sohbet araması 200 karakteri aşamaz.".to_string());
    }
    let query_terms: HashSet<String> = turkish_lowercase(query)
        .split(|character: char| !character.is_alphanumeric())
        .filter(|term| term.chars().count() > 1)
        .map(str::to_string)
        .collect();
    if query_terms.is_empty() {
        return Ok(Vec::new());
    }
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT c.id,c.title,c.created_at,c.updated_at,c.summary,c.summary_message_count,m.content FROM ai_conversations c
         LEFT JOIN ai_messages m ON m.conversation_id=c.id
         ORDER BY c.updated_at DESC,c.created_at DESC,m.created_at ASC,m.rowid ASC"
    ).map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| Ok((AiConversation {
        id: row.get(0)?, title: row.get(1)?, created_at: row.get(2)?, updated_at: row.get(3)?,
        summary: row.get(4)?, summary_message_count: row.get(5)?,
    }, row.get::<_, Option<String>>(6)?))).map_err(|e| e.to_string())?;
    let mut conversations = Vec::new();
    let mut matched_terms: Vec<HashSet<String>> = Vec::new();
    let mut index_by_id = HashMap::new();
    for row in rows {
        let (conversation, message) = row.map_err(|e| e.to_string())?;
        let index = if let Some(index) = index_by_id.get(&conversation.id) {
            *index
        } else {
            let index = conversations.len();
            index_by_id.insert(conversation.id.clone(), index);
            conversations.push(conversation.clone());
            matched_terms.push(HashSet::new());
            index
        };
        let searchable = turkish_lowercase(&format!(
            "{}\n{}\n{}",
            conversation.title,
            conversation.summary,
            message.as_deref().unwrap_or("")
        ));
        for term in &query_terms {
            if searchable.contains(term) {
                matched_terms[index].insert(term.clone());
            }
        }
    }
    Ok(conversations
        .into_iter()
        .zip(matched_terms)
        .filter_map(|(conversation, matched)| (matched.len() == query_terms.len()).then_some(conversation))
        .collect())
}

#[tauri::command]
pub fn ai_create_conversation(
    state: State<'_, DbState>,
    conversation: AiConversation,
) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    create_conversation_record(&conn, &conversation)
}

fn create_conversation_record(conn: &rusqlite::Connection, conversation: &AiConversation) -> Result<(), String> {
    conn.execute(
        "INSERT INTO ai_conversations (id, title, created_at, updated_at, summary, summary_message_count)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            conversation.id,
            conversation.title,
            conversation.created_at,
            conversation.updated_at,
            conversation.summary,
            conversation.summary_message_count
        ],
    )
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn ai_update_conversation_summary(
    state: State<'_, DbState>,
    id: String,
    summary: String,
    summary_message_count: i64,
) -> Result<(), String> {
    if summary.chars().count() > 12_000 || summary_message_count < 0 {
        return Err("Sohbet özeti sınırları aşıyor.".to_string());
    }
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let changed = conn.execute(
        "UPDATE ai_conversations SET summary = ?1, summary_message_count = ?2 WHERE id = ?3",
        params![summary.trim(), summary_message_count, id],
    ).map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("Sohbet bulunamadı.".to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn ai_rename_conversation(
    state: State<'_, DbState>,
    id: String,
    title: String,
    updated_at: String,
) -> Result<(), String> {
    let title = title.trim();
    if title.is_empty() || title.chars().count() > 100 {
        return Err("Sohbet adı 1–100 karakter arasında olmalı.".to_string());
    }
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let changed = conn
        .execute(
            "UPDATE ai_conversations SET title = ?1, updated_at = ?2 WHERE id = ?3",
            params![title, updated_at, id],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("Sohbet bulunamadı.".to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn ai_delete_conversation(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM ai_conversations WHERE id = ?1", params![id])
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn ai_list_messages(
    state: State<'_, DbState>,
    conversation_id: String,
) -> Result<Vec<AiStoredMessage>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    list_messages_record(&conn, &conversation_id)
}

fn list_messages_record(conn: &rusqlite::Connection, conversation_id: &str) -> Result<Vec<AiStoredMessage>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, conversation_id, role, content, created_at, sources_json
             FROM ai_messages WHERE conversation_id = ?1 ORDER BY created_at ASC, rowid ASC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![conversation_id], |row| {
            Ok(AiStoredMessage {
                id: row.get(0)?,
                conversation_id: row.get(1)?,
                role: row.get(2)?,
                content: row.get(3)?,
                created_at: row.get(4)?,
                sources: serde_json::from_str::<Vec<AiSearchResult>>(&row.get::<_, String>(5)?)
                    .unwrap_or_default(),
            })
        })
        .map_err(|e| e.to_string())?;
    let messages = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(messages)
}

#[tauri::command]
pub fn ai_save_message(state: State<'_, DbState>, message: AiStoredMessage) -> Result<(), String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    save_message_record(&mut conn, &message)
}

fn save_message_record(conn: &mut rusqlite::Connection, message: &AiStoredMessage) -> Result<(), String> {
    if !matches!(message.role.as_str(), "user" | "assistant" | "system") {
        return Err("Geçersiz mesaj rolü.".to_string());
    }
    if message.content.chars().count() > 200_000 {
        return Err("Mesaj 200.000 karakter sınırını aşıyor.".to_string());
    }
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
                "INSERT INTO ai_messages (id, conversation_id, role, content, created_at, sources_json)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(id) DO UPDATE SET content = excluded.content, sources_json = excluded.sources_json",
        params![
            message.id,
            message.conversation_id,
            message.role,
            message.content,
            message.created_at,
            serde_json::to_string(&message.sources).map_err(|e| e.to_string())?
        ],
    )
    .map_err(|e| e.to_string())?;
    tx.execute(
        "UPDATE ai_conversations SET updated_at = ?1,
         title = CASE WHEN title = 'Yeni sohbet' AND ?2 = 'user'
                      THEN substr(?3, 1, 72) ELSE title END
         WHERE id = ?4",
        params![
            message.created_at,
            message.role,
            message.content.trim(),
            message.conversation_id
        ],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> rusqlite::Connection {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        conn.execute_batch(dali_db::SCHEMA_SQL).unwrap();
        conn
    }

    #[test]
    fn retrieval_normalizes_turkish_and_applies_calibrated_hybrid_and_fallback_cutoffs() {
        assert_eq!(lexical_score("İş akışı", "Günlük iş akışı planı"), 1.0);
        assert_eq!(lexical_score("Iş akışı", "günlük iş akışı planı"), 1.0);
        assert_eq!(retrieval_score(Some(0.6), 0.2), Some(0.5));
        assert_eq!(retrieval_score(Some(0.5), 0.0), None);
        assert_eq!(retrieval_score(None, 0.5), Some(0.5));
        assert_eq!(retrieval_score(None, 0.25), None);
    }

    #[test]
    fn memory_validation_upsert_and_delete_keep_semantic_index_consistent() {
        let mut conn = db();
        let memory = AiMemory { id: "m1".into(), content: "  Kullanıcı sabah odaklanmayı tercih ediyor.  ".into(), source: "chat".into(), created_at: "2026-11-01".into(), updated_at: "2026-11-01".into() };
        assert!(validate_memory_content(" ").is_err());
        assert!(save_memory_record(&mut conn, &memory).is_ok());
        conn.execute("INSERT INTO ai_documents (id, source_type, source_id, title, content, updated_at) VALUES ('m1', 'memories', 'm1', 'memory', 'old', '2026')", []).unwrap();
        let updated = AiMemory { content: "Yeni tercih kaydı".into(), updated_at: "2026-11-02".into(), ..memory.clone() };
        save_memory_record(&mut conn, &updated).unwrap();
        let content: String = conn.query_row("SELECT content FROM ai_memories WHERE id='m1'", [], |row| row.get(0)).unwrap();
        assert_eq!(content, "Yeni tercih kaydı");
        let stale: i64 = conn.query_row("SELECT count(*) FROM ai_documents WHERE source_type='memories' AND source_id='m1'", [], |row| row.get(0)).unwrap();
        assert_eq!(stale, 0);
        save_memory_record(&mut conn, &memory).unwrap();
        delete_memory_record(&mut conn, "m1").unwrap();
        let count: i64 = conn.query_row("SELECT count(*) FROM ai_memories WHERE id='m1'", [], |row| row.get(0)).unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn conversation_and_message_persistence_round_trip_sources_and_title() {
        let mut conn = db();
        create_conversation_record(&conn, &AiConversation { id: "c1".into(), title: "Yeni sohbet".into(), created_at: "2026-11-01T09:00:00Z".into(), updated_at: "2026-11-01T09:00:00Z".into(), summary: String::new(), summary_message_count: 0 }).unwrap();
        let source = AiSearchResult { id: "t1".into(), source_type: "tasks".into(), source_id: "t1".into(), title: "SEO planı".into(), content: "Anahtar kelimeleri gözden geçir".into(), score: 0.91, semantic_search: true };
        let message = AiStoredMessage { id: "msg1".into(), conversation_id: "c1".into(), role: "user".into(), content: "SEO planını özetle".into(), created_at: "2026-11-01T09:01:00Z".into(), sources: vec![source] };
        save_message_record(&mut conn, &message).unwrap();
        let messages = list_messages_record(&conn, "c1").unwrap();
        assert_eq!(messages.len(), 1);
        assert_eq!(messages[0].sources[0].title, "SEO planı");
        let (title, updated): (String, String) = conn.query_row("SELECT title, updated_at FROM ai_conversations WHERE id='c1'", [], |row| Ok((row.get(0)?, row.get(1)?))).unwrap();
        assert_eq!(title, "SEO planını özetle");
        assert_eq!(updated, message.created_at);
        let invalid = AiStoredMessage { role: "tool".into(), ..message };
        assert!(save_message_record(&mut conn, &invalid).is_err());
    }
}
