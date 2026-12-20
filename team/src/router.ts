import { router as expo } from "expo-router";
import { navigateAfterPress } from "./pressNavigation";

export const router: typeof expo = {
  ...expo,
  push: (...args) => navigateAfterPress(() => expo.push(...args)),
  navigate: (...args) => navigateAfterPress(() => expo.navigate(...args)),
  replace: (...args) => navigateAfterPress(() => expo.replace(...args)),
  dismissTo: (...args) => navigateAfterPress(() => expo.dismissTo(...args)),
  back: () => navigateAfterPress(() => expo.back()),
};
