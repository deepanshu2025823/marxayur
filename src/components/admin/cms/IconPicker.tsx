"use client";

import { useState } from "react";
import { IconInput } from "./inputs";

/** Uncontrolled-from-outside icon input (for server-rendered forms). */
export function IconPicker({ name, defaultValue = "", label = "Icon (Material Icons)" }: { name: string; defaultValue?: string; label?: string }) {
  const [v, setV] = useState(defaultValue);
  return <IconInput name={name} label={label} value={v} onChange={setV} />;
}
