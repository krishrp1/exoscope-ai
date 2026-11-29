// Production stand-in for the Developer View's two entry points. next.config.ts
// points "@/dev-view/mount" and "@/dev-view/header-button" here when the feature
// is off, so production builds contain none of the real Developer View code.
export function DevViewMount() {
  return null;
}

export function DevViewButton() {
  return null;
}
