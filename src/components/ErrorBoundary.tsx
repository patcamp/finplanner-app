import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  message: string | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { message: null }

  static getDerivedStateFromError(error: Error): State {
    return { message: error.message || 'The planning screen could not be shown.' }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack)
  }

  render() {
    if (this.state.message) {
      return (
        <div className="page">
          <h1>This screen needs a refresh</h1>
          <p className="lede">
            The plan is still saved in this browser. Reload the page to continue the meeting.
          </p>
          <p className="form-error">{this.state.message}</p>
        </div>
      )
    }
    return this.props.children
  }
}
