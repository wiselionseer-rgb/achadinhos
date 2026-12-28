import React from "react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: "" };
  declare props: ErrorBoundaryProps;
  declare setState: (state: Partial<ErrorBoundaryState>) => void;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Ocorreu um erro inesperado ao carregar a página.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("Application ErrorBoundary caught:", error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = "Algo saiu fora do esperado ao sincronizar os dados.";
      if (this.state.message.includes("Quota exceeded")) {
        friendly =
          "O limite diário gratuito do banco de dados foi atingido hoje. Tente novamente amanhã.";
      } else if (this.state.message.includes("Missing or insufficient permissions")) {
        friendly =
          "Sem permissão para acessar este recurso. Faça login com a conta de administrador.";
      }

      return (
        <div className="min-h-dvh bg-canvas flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-white border border-line shadow-lg p-6 text-center space-y-4">
            <h1 className="font-display text-xl font-extrabold text-ink">
              Clube de Achadinhos
            </h1>
            <p className="text-sm text-ink-secondary">{friendly}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-xl bg-berry hover:bg-berry-dark text-white text-sm font-bold cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
