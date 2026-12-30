type Service = {
  checkForUpdateAsync(): Promise<{isAvailable: boolean; isRollBackToEmbedded: boolean; reason?: string}>;
  fetchUpdateAsync(): Promise<{isNew: boolean; isRollBackToEmbedded: boolean}>;
};

export async function checkOta(service: Service, downloading: () => void) {
  try {
    const result = await service.checkForUpdateAsync();
    if (result.reason === "updatePreviouslyFailed") return "failedLaunch";
    if (!result.isAvailable && !result.isRollBackToEmbedded) return "current";
    downloading();
    try {
      const file = await service.fetchUpdateAsync();
      return file.isNew || file.isRollBackToEmbedded ? "ready" : "current";
    } catch { return "downloadError"; }
  } catch { return "checkError"; }
}
