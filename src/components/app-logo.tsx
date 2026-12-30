// Paths from Simple Icons (CC0). The marks belong to Strava, Garmin and Apple.
const LOGOS: Record<string, { viewBox: string; fill: string; path: string }> = {
  Strava: {
    viewBox: "0 0 24 24",
    fill: "#fc4c02",
    path: "M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169",
  },
  // only the triangle: the full wordmark is unreadable at this size
  Garmin: {
    viewBox: "19.6 8.6 2.9 2.9",
    fill: "#007cc3",
    path: "M22.134 11.051h-2.165c-.079 0-.148-.039-.187-.108s-.039-.146 0-.215l1.084-1.874a.21.21 0 0 1 .187-.108.21.21 0 0 1 .187.108l1.084 1.874a.203.203 0 0 1 0 .215.22.22 0 0 1-.19.108z",
  },
  "Apple Watch": {
    viewBox: "0 0 24 24",
    fill: "currentColor",
    path: "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701",
  },
};

export function AppLogo({ app }: { app: string }) {
  const logo = LOGOS[app];
  return (
    <svg aria-hidden viewBox={logo.viewBox} fill={logo.fill} className="size-4 shrink-0">
      <path d={logo.path} />
    </svg>
  );
}
