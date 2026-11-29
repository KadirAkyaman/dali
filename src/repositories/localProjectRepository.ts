import { Project } from '../types/project';
import { persistCollection } from '../services/storageBridge';

const STORAGE_KEY = 'dali_projects';

export class LocalProjectRepository {
  getProjects(): Project[] {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  }

  saveProjects(projects: Project[]): void {
    try {
      persistCollection('dali_projects', projects);
    } catch (e) {
      console.error('Projeler kaydedilemedi:', e);
    }
  }

  createProject(data: Omit<Project, 'id' | 'created_at'>): Project {
    const projects = this.getProjects();
    const newProj: Project = {
      ...data,
      id: `proj-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      created_at: new Date().toISOString(),
    };
    projects.push(newProj);
    this.saveProjects(projects);
    return newProj;
  }

  updateProject(id: string, updates: Partial<Project>): Project {
    const projects = this.getProjects();
    const index = projects.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new Error(`Project ${id} not found`);
    }
    const updated = { ...projects[index], ...updates };
    projects[index] = updated;
    this.saveProjects(projects);
    return updated;
  }

  deleteProject(id: string): boolean {
    const projects = this.getProjects();
    const filtered = projects.filter((p) => p.id !== id);
    if (filtered.length === projects.length) return false;
    this.saveProjects(filtered);
    return true;
  }
}

export const localProjectRepository = new LocalProjectRepository();
