import Svg, { Path } from "react-native-svg";

const SHAPES = {
  check: "M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h4", stories: "M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5",
  now: "M12 3v11M12 18v2.5M4 21V8l5-5h6l5 5v13z", alerts: "M6 17V11a6 6 0 0 1 12 0v6l2 1.5H4zM10 21h4M12 3v2", you: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.5 3.5-6.5 8-6.5s8 2 8 6.5",
};
export function Icon({ name, colour, size = 25 }: { name: keyof typeof SHAPES; colour: string; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><Path d={SHAPES[name]} fill="none" stroke={colour} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" /></Svg>;
}
