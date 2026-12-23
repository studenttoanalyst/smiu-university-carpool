import { Image, type ImageStyle, type StyleProp } from "react-native";
import { icons, type IconName } from "../assets";
import { colors } from "../theme";

export function Icon({
  name,
  size = 24,
  color = colors.text,
  style,
  label,
}: {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<ImageStyle>;
  label?: string;
}) {
  return (
    <Image
      source={icons[name]}
      accessibilityLabel={label}
      resizeMode="contain"
      style={[
        {
          width: size,
          height: size,
          tintColor: color,
        },
        style,
      ]}
    />
  );
}
