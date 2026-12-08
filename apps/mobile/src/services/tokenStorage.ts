import AsyncStorage from "@react-native-async-storage/async-storage";

const TOKEN_KEY = "runclaim.authToken";
let memoryToken: string | null = null;

export async function saveToken(token: string): Promise<void> {
  memoryToken = token;
  try {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } catch {
  }
}

export async function getToken(): Promise<string | null> {
  try {
    return (await AsyncStorage.getItem(TOKEN_KEY)) ?? memoryToken;
  } catch {
    return memoryToken;
  }
}

export async function clearToken(): Promise<void> {
  memoryToken = null;
  try {
    await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
  }
}
