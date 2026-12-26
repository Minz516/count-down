import type { ComponentPropsWithoutRef } from "react";

// The icons of Phosphor (https://phosphoricons.com, version 2) that the site uses, drawn the same way.
// The package puts all six weights of every icon in the bundle, so only the drawn ones are kept here.
// One file for each icon: the bundler repeats a file in every page group that needs part of it.
// To add one, copy the "regular" path from https://github.com/phosphor-icons/core/tree/main/assets.
export interface IconProps extends ComponentPropsWithoutRef<"svg"> {
  size: number;
}

export interface TwoWeightIconProps extends IconProps {
  weight?: "regular" | "bold";
}

export function Svg({ size, d, ...props }: IconProps & { d: string }) {
  return (
    <svg width={size} height={size} fill="currentColor" viewBox="0 0 256 256" {...props}>
      <path d={d} />
    </svg>
  );
}
