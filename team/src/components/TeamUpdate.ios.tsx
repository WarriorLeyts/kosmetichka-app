import { Alert, Linking } from "react-native";
import { UpdatePanel, releaseBase, useUpdateStartup } from "./UpdatePanel";

export function TeamUpdate() {
  useUpdateStartup();
  return null;
}

function install() {
  Alert.alert("Обновление Team для iPhone", "Скачайте IPA и установите его с подписью тем же способом, что и предыдущую версию.", [
    { text: "Отмена", style: "cancel" },
    { text: "Скачать IPA", onPress: () => void Linking.openURL(releaseBase + "kosmetichka-team.ipa")
      .catch(() => Alert.alert("Не удалось открыть ссылку")) },
  ]);
}

export function TeamUpdateRow() {
  return <UpdatePanel install={install} />;
}
