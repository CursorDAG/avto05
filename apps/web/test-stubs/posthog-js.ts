import type { beforeEach } from 'vitest';

export type PostHog = {
  init: (...args: unknown[]) => void;
  capture: (event: string, props?: unknown) => void;
  identify: (id: string, traits?: unknown) => void;
  opt_in_capturing: () => void;
  opt_out_capturing: () => void;
  reset: () => void;
};

const calls = {
  init: [] as unknown[][],
  capture: [] as unknown[][],
  identify: [] as unknown[][],
  opt_in_capturing: 0,
  opt_out_capturing: 0,
  reset: 0,
};

const stub: PostHog = {
  init: (...args) => {
    calls.init.push(args);
  },
  capture: (event, props) => {
    calls.capture.push([event, props]);
  },
  identify: (id, traits) => {
    calls.identify.push([id, traits]);
  },
  opt_in_capturing: () => {
    calls.opt_in_capturing += 1;
  },
  opt_out_capturing: () => {
    calls.opt_out_capturing += 1;
  },
  reset: () => {
    calls.reset += 1;
  },
};

export function __resetStub(): void {
  calls.init = [];
  calls.capture = [];
  calls.identify = [];
  calls.opt_in_capturing = 0;
  calls.opt_out_capturing = 0;
  calls.reset = 0;
}

export function __getStubCalls(): typeof calls {
  return calls;
}

export default stub;

export type { beforeEach };
