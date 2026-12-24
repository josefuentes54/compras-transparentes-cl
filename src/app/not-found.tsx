import type { Metadata } from "next";
import { NoEncontrada } from "@/features/explorador/NoEncontrada";

export const metadata: Metadata = { title: "Compras Transparentes" };

export default function NotFound() {
  return <NoEncontrada />;
}
