import { Image, type ImageStyle, type StyleProp } from "react-native";
import { logos } from "../assets";

export type WordmarkVariant =
  | "enLight"
  | "enDark"
  | "urNaskhLight"
  | "urNaskhDark"
  | "urKufiLight"
  | "urKufiDark";

const ASPECT_RATIO: Record<WordmarkVariant, number> = {
  enLight: 462 / 128,
  enDark: 462 / 128,
  urNaskhLight: 266 / 128,
  urNaskhDark: 266 / 128,
  urKufiLight: 266 / 128,
  urKufiDark: 266 / 128,
};

const SOURCE: Record<WordmarkVariant, number> = {
  enLight: logos.wordmarkEnLight,
  enDark: logos.wordmarkEnDark,
  urNaskhLight: logos.wordmarkUrNaskhLight,
  urNaskhDark: logos.wordmarkUrNaskhDark,
  urKufiLight: logos.wordmarkUrKufiLight,
  urKufiDark: logos.wordmarkUrKufiDark,
};

export function Wordmark({
  variant = "enLight",
  width = 240,
  style,
}: {
  variant?: WordmarkVariant;
  width?: number;
  style?: StyleProp<ImageStyle>;
}) {
  const height = Math.round(width / ASPECT_RATIO[variant]);
  return (
    <Image
      source={SOURCE[variant]}
      accessibilityLabel="Humraah logo"
      resizeMode="contain"
      style={[{ width, height }, style]}
    />
  );
}
