import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ColorsPage from "../pages/colors";
import FocusPage from "../pages/focus";
import IconographyPage from "../pages/iconography";
import LayersPage from "../pages/layers";
import MotionPage from "../pages/motion";
import RadiusPage from "../pages/radius";
import ShadowsPage from "../pages/shadows";
import SpacingPage from "../pages/spacing";
import TypographyPage from "../pages/typography";

const pages = {
  colors: ColorsPage,
  typography: TypographyPage,
  radius: RadiusPage,
  shadows: ShadowsPage,
  spacing: SpacingPage,
  motion: MotionPage,
  iconography: IconographyPage,
  focus: FocusPage,
  layers: LayersPage,
};

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return Object.keys(pages).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: pages[slug as keyof typeof pages] ? `${slug[0].toUpperCase()}${slug.slice(1)} · Design System · TavrixUI` : "Not found" };
}

export default function DesignSystemDetail({ params }: Props) {
  return (
    <Suspense>
      <DesignSystemContent params={params} />
    </Suspense>
  );
}

async function DesignSystemContent({ params }: Props) {
  const { slug } = await params;
  const Page = pages[slug as keyof typeof pages];
  if (!Page) notFound();
  return <Page />;
}
