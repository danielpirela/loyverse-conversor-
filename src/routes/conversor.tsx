import { createFileRoute } from "@tanstack/react-router";

import { PricingDashboard } from "../components/pricing-dashboard";

export const Route = createFileRoute("/conversor")({
  component: PricingDashboard,
});
