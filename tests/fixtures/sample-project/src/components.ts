export interface Repo {
  find(id: number): unknown;
}

export class BaseComponent {
  render(): void {}
}

export class ButtonComponent extends BaseComponent {
  click(): void {}
}

export class ModalComponent extends BaseComponent {
  open(): void {}
}

export class UserRepo implements Repo {
  find(id: number): unknown {
    return null;
  }
}

export class CachedUserRepo extends UserRepo implements Repo {
  find(id: number): unknown {
    return null;
  }
}
