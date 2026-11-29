// ExoScope's next.config routes every *.css file through the Tailwind loader as a
// global stylesheet, which disables CSS Modules. So these styles live in a global
// stylesheet whose classes are all prefixed "dv-", and this maps keys to those names.
import "./dev-view.css";

const styles: Readonly<Record<string, string>> = new Proxy(
  {},
  { get: (_target, key) => (typeof key === "string" ? `dv-${key}` : undefined) },
);
export default styles;
