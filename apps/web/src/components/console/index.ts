// La console de réseau : les pièces partagées d'OPSnet, d'Hospinet et d'Abris.
export { ConsoleBand, type BandMetric, type RailSegment } from "@/components/console/ConsoleBand";
export { NodeCard, NODE_GRID, type NodeStat } from "@/components/console/NodeCard";
export { NodeGroup } from "@/components/console/NodeGroup";
export { FilterChips, type ChipOption } from "@/components/console/FilterChips";
export { Dossier, DossierIdentity, FactList, ArcGauge } from "@/components/console/Dossier";
export { TickMeter } from "@/components/console/TickMeter";
export { Insignia } from "@/components/console/Insignia";
export { SIGNAL_TEXT, SIGNAL_FILL, SIGNAL_EDGE, SIGNAL_HALO, loadSignal, readinessSignal, type Signal } from "@/components/console/signal";
export { Composer, ComposerStep, ComposerPreview, ComposeLauncher, ChoiceTiles, Stepper, RangeMeter, Preflight, COMPOSE_INPUT, COMPOSE_LABEL, type Tile, type PreflightItem } from "@/components/console/Composer";
export { PointPicker, coordsLabel } from "@/components/console/PointPicker";
export { LeadPicker, invalidateLeadCandidates } from "@/components/console/LeadPicker";
export { ChipPicker, ChipList } from "@/components/console/ChipPicker";
