type Artwork = { className?: string };

export function CampusGoose({ scene, className }: Artwork & {scene: "labs" | "login" | "search"}) {
  return <img alt="" width={304} height={170} src={`/illustrations/${scene}.svg`} className={className} />;
}

export function EventsArt(props: Artwork) {
  return <img alt="" width={80} height={56} src="/illustrations/events.svg" {...props} />;
}

export function DirectoryArt(props: Artwork) {
  return <img alt="" width={80} height={56} src="/illustrations/directory.svg" {...props} />;
}

export function ResourcesArt(props: Artwork) {
  return <img alt="" width={80} height={56} src="/illustrations/resources.svg" {...props} />;
}

export function InboxArt(props: Artwork) {
  return <img alt="" width={80} height={56} src="/illustrations/inbox.svg" {...props} />;
}
