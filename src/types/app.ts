import type { Env } from "../env";

export type AppBindings = {
  Bindings: Env;
  Variables: {
    user: {
      id: string;
      role: string;
      organizationId: string | null;
      email?: string;
    };
  };
};
