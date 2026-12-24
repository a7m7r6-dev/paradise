export function Hero3DFallback() {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-[2rem] surface-plinth flex items-center justify-center p-6">
      <div className="absolute -top-12 -left-12 h-56 w-56 rounded-full bg-olive/20 blur-2xl" />
      <div className="absolute -bottom-10 right-6 h-44 w-44 rounded-full bg-sun/35 blur-2xl" />
      <div className="relative w-full max-w-sm">
        <img
          src="/seed/banner-main.jpg"
          alt="تشكيلة بارادايس"
          className="w-full h-80 md:h-[420px] object-cover rounded-[1.6rem] shadow-studio border border-white/60"
        />
        <div className="absolute -bottom-4 -right-4 h-16 w-16 rounded-2xl bg-sun shadow-float rotate-12 border border-white/70" />
      </div>
    </div>
  );
}
