import Image from "next/image";

export function UserPhoto({ src, size }: { src: string | null | undefined; size: number }) {
  if (src) return <Image className="profile-photo" src={src} alt="" width={size} height={size} unoptimized />;
  return (
    <svg className="profile-user-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}
