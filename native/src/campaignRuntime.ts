import { LEGACY_CAMPAIGN, campaignActive, capSnowEnd, snowEnded, type Campaign } from "./campaign";
let campaign = LEGACY_CAMPAIGN;
let ended = snowEnded();
let revision = 0;
let live = campaignActive(campaign);
const listeners = new Set<() => void>();
export const getPricingCampaign = () => campaign;
export const campaignRevision = () => revision;
export function subscribeCampaign(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function setPricingCampaign(next: Campaign) {
  next = capSnowEnd(next);
  const changed = ended !== snowEnded() || JSON.stringify(next) !== JSON.stringify(campaign) || live !== campaignActive(next);
  ended = snowEnded();
  campaign = next; live = campaignActive(next);
  if (changed) { revision++; listeners.forEach(fn => fn()); }
}
