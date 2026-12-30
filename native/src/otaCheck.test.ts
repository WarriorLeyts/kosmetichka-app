import { expect, it, vi } from "vitest";
import { checkOta } from "./otaCheck";

const noUpdate = { isAvailable: false, isRollBackToEmbedded: false };
it("does not fetch an old bundle or one that failed to launch", async () => {
  const fetchUpdateAsync = vi.fn();
  const checkForUpdateAsync = vi.fn().mockResolvedValueOnce(noUpdate)
    .mockResolvedValueOnce({ ...noUpdate, reason: "updatePreviouslyFailed" });
  const api = { fetchUpdateAsync, checkForUpdateAsync };
  expect(await checkOta(api, vi.fn())).toBe("current");
  expect(await checkOta(api, vi.fn())).toBe("failedLaunch");
  expect(fetchUpdateAsync).not.toHaveBeenCalled();
});
it("distinguishes network errors, download failure and ready to restart", async () => {
  const api = {
    checkForUpdateAsync: vi.fn().mockRejectedValueOnce(Error()).mockResolvedValue({ ...noUpdate, isAvailable: true }),
    fetchUpdateAsync: vi.fn().mockRejectedValueOnce(Error()).mockResolvedValue({ isNew: true }),
  };
  const progress = vi.fn();
  expect(await checkOta(api, progress)).toBe("checkError");
  expect(await checkOta(api, progress)).toBe("downloadError");
  expect(await checkOta(api, progress)).toBe("ready");
  expect(progress).toHaveBeenCalledTimes(2);
});
