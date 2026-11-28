import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from './Button';
import styles from './ErrorBoundary.module.css';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Bilinmeyen uygulama hatası.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Dali ErrorBoundary yakaladı:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className={styles.wrapper}>
          <div className={styles.card}>
            <div className={styles.icon}>
              <AlertTriangle size={24} />
            </div>
            <h2 className={styles.title}>Beklenmedik bir hata oluştu</h2>
            <p className={styles.desc}>
              Verilerin güvenle korundu. Görünümü sıfırlayarak devam edebilirsin.
            </p>
            {this.state.errorMessage && (
              <code className={styles.code}>{this.state.errorMessage}</code>
            )}
            <Button variant="primary" icon={<RotateCcw size={14} />} onClick={this.handleReset}>
              Yeniden Dene
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
