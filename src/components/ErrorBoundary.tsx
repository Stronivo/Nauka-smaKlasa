import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error(error)
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper p-6">
        <div className="card max-w-md p-8">
          <div className="kicker mb-2">Coś poszło nie tak</div>
          <h1 className="title text-2xl">Wystąpił nieoczekiwany błąd</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-2">
            Twoje dane są bezpieczne — zapisują się na bieżąco na tym urządzeniu. Odśwież stronę, aby kontynuować.
          </p>
          <pre className="mt-4 max-h-32 overflow-auto rounded-lg bg-surface-2 p-3 text-xs text-ink-3">{this.state.error.message}</pre>
          <div className="mt-6 flex gap-2">
            <button className="btn btn-primary" onClick={() => location.reload()}>
              Odśwież
            </button>
            <button
              className="btn btn-outline"
              onClick={() => {
                location.hash = '#/'
                location.reload()
              }}
            >
              Wróć na pulpit
            </button>
          </div>
        </div>
      </div>
    )
  }
}
