export interface ReadableStore<S> {
  getState: () => S;
  subscribe: (listener: () => void) => () => void;
}

export class BaseStore<S> implements ReadableStore<S> {
  protected state: S;
  private readonly listeners = new Set<() => void>();

  constructor(initialState: S) {
    this.state = initialState;
  }

  getState = (): S => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  protected setState(next: S): void {
    this.state = next;
    for (const listener of Array.from(this.listeners)) {
      listener();
    }
  }

  protected patchState(patch: Partial<S>): void {
    this.setState({ ...this.state, ...patch });
  }
}
