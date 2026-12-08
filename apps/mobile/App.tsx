import { useFonts } from "expo-font";
import {
  InterTight_400Regular,
  InterTight_500Medium,
  InterTight_600SemiBold,
  InterTight_700Bold,
  InterTight_700Bold_Italic,
  InterTight_800ExtraBold,
  InterTight_800ExtraBold_Italic,
  InterTight_900Black,
  InterTight_900Black_Italic,
} from "@expo-google-fonts/inter-tight";
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_600SemiBold,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { PhoneFrame } from "./src/components/PhoneFrame";
import { ToastProvider } from "./src/components/Toast";
import { AppNavigator } from "./src/navigation/AppNavigator";
import { PACE } from "./src/theme/paceline";

export default function App() {
  const [fontsReady] = useFonts({
    InterTight_400Regular,
    InterTight_500Medium,
    InterTight_600SemiBold,
    InterTight_700Bold,
    InterTight_700Bold_Italic,
    InterTight_800ExtraBold,
    InterTight_800ExtraBold_Italic,
    InterTight_900Black,
    InterTight_900Black_Italic,
    JetBrainsMono_400Regular,
    JetBrainsMono_600SemiBold,
    JetBrainsMono_700Bold,
  });

  if (!fontsReady) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={PACE.orange} />
      </View>
    );
  }

  return (
    <PhoneFrame>
      <ToastProvider>
        <AppNavigator />
      </ToastProvider>
    </PhoneFrame>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: PACE.bg,
    alignItems: "center",
    justifyContent: "center",
  },
});
