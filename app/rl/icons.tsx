import React from "react"

export type MilestoneId =
  | "wood_pick"
  | "stone_pick"
  | "furnace"
  | "iron_ingot"
  | "iron_pick"
  | "bucket"
  | "flint_steel"
  | "diamond"
  | "diamond_pick"
  | "obsidian"
  | "nether"
  | "blaze_rod"
  | "ender_eye"
  | "end_portal"
  | "dragon"

export interface MilestoneMeta {
  stage: number
  id: MilestoneId
  short: string
  label: string
  src: string
  is3D?: boolean
}

export const MILESTONES: MilestoneMeta[] = [
  {
    stage: 1,
    id: "wood_pick",
    short: "wood",
    label: "Wooden Pickaxe",
    src: "/preview-icons/wood_pickaxe.png",
  },
  {
    stage: 2,
    id: "stone_pick",
    short: "stone",
    label: "Stone Pickaxe",
    src: "/preview-icons/stone_pickaxe.png",
  },
  {
    stage: 3,
    id: "furnace",
    short: "furnace",
    label: "Furnace",
    src: "/preview-icons/furnace_3d.png",
    is3D: true,
  },
  {
    stage: 4,
    id: "iron_ingot",
    short: "iron",
    label: "Iron Ingot",
    src: "/preview-icons/iron_ingot.png",
  },
  {
    stage: 5,
    id: "iron_pick",
    short: "iron pick",
    label: "Iron Pickaxe",
    src: "/preview-icons/iron_pickaxe.png",
  },
  {
    stage: 6,
    id: "bucket",
    short: "water",
    label: "Water Bucket",
    src: "/preview-icons/bucket_water.png",
  },
  {
    stage: 7,
    id: "flint_steel",
    short: "flint",
    label: "Flint & Steel",
    src: "/preview-icons/flint_and_steel.png",
  },
  {
    stage: 8,
    id: "diamond",
    short: "diamond",
    label: "Diamond",
    src: "/preview-icons/diamond.png",
  },
  {
    stage: 9,
    id: "diamond_pick",
    short: "dia pick",
    label: "Diamond Pickaxe",
    src: "/preview-icons/diamond_pickaxe.png",
  },
  {
    stage: 10,
    id: "obsidian",
    short: "obsidian",
    label: "Obsidian",
    src: "/preview-icons/obsidian_3d.png",
    is3D: true,
  },
  {
    stage: 11,
    id: "nether",
    short: "nether",
    label: "Enter Nether",
    src: "/preview-icons/portal.gif",
    is3D: true,
  },
  {
    stage: 12,
    id: "blaze_rod",
    short: "blaze",
    label: "Blaze Rod",
    src: "/preview-icons/blaze_rod.png",
  },
  {
    stage: 13,
    id: "ender_eye",
    short: "eye",
    label: "Eye of Ender",
    src: "/preview-icons/ender_eye.png",
  },
  {
    stage: 14,
    id: "end_portal",
    short: "the end",
    label: "End Portal Frame",
    src: "/preview-icons/end_portal_3d.png",
    is3D: true,
  },
  {
    stage: 15,
    id: "dragon",
    short: "dragon",
    label: "Ender Dragon Egg",
    src: "/preview-icons/dragon_egg_3d.png",
    is3D: true,
  },
]

export const MILESTONE_BY_ID: Record<MilestoneId, MilestoneMeta> =
  Object.fromEntries(MILESTONES.map((m) => [m.id, m])) as Record<
    MilestoneId,
    MilestoneMeta
  >

export function MilestoneIcon({
  id,
  size = 24,
  className,
}: {
  id: MilestoneId
  size?: number
  className?: string
}) {
  const meta = MILESTONE_BY_ID[id]
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={meta.src}
      alt={meta.label}
      title={meta.label}
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        imageRendering: "pixelated",
        display: "inline-block",
        flexShrink: 0,
      }}
    />
  )
}

export function SvgMilestoneIcon({
  id,
  x,
  y,
  size = 22,
}: {
  id: MilestoneId
  x: number
  y: number
  size?: number
}) {
  const meta = MILESTONE_BY_ID[id]
  return (
    <image
      href={meta.src}
      x={x}
      y={y}
      width={size}
      height={size}
      style={{ imageRendering: "pixelated" }}
    />
  )
}
