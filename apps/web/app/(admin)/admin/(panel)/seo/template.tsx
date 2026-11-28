/** Re-mounted on every section change, so the new page eases in (not for reduced motion). */
export default function SeoTemplate({ children }: { children: React.ReactNode }) {
  return <div className="motion-safe:animate-[page-in_320ms_var(--ease-luxe)_both]">{children}</div>;
}
