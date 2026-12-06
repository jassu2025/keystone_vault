function KeyLogo() {
  return (
    <div className="mb-3 flex justify-center">
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-[#262B31] bg-[#14171A]">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#00E5A0"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="7.5" cy="15.5" r="5.5" />
          <path d="m21 2-9.6 9.6" />
          <path d="m15.5 7.5 3 3L22 7l-3-3" />
        </svg>
      </div>
    </div>
  );
}

export default function AuthCard({ title, children, footer }) {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-8">
      <section className="w-[360px] max-w-[92vw] rounded-[0.75rem] border border-[#262B31] bg-[#1C2024E6] p-8 shadow-[0_0_40px_#00E5A01F] backdrop-blur-[6px] motion-reduce:shadow-none">
        <KeyLogo />
        <h1 className="mb-6 text-center text-[1.5rem] font-bold leading-tight text-[#D9FFF1]">
          {title}
        </h1>
        {children}
        {footer && (
          <div className="mt-6 text-center text-sm text-[#D9FFF199]">
            {footer}
          </div>
        )}
      </section>
    </div>
  );
}
