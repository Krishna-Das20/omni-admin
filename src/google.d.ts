/** The parts of Google Identity Services the sign-in screen uses. */
interface Window {
  google?: {
    accounts: {
      id: {
        initialize(options: {
          client_id: string;
          callback: (response: { credential: string }) => void;
          ux_mode?: 'popup';
          login_hint?: string;
        }): void;
        renderButton(
          parent: HTMLElement,
          options: {
            type: 'standard';
            theme: 'outline' | 'filled_black';
            size: 'large';
            shape: 'rectangular';
            text: 'signin_with';
            width?: number;
          },
        ): void;
        disableAutoSelect(): void;
      };
    };
  };
}

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}
