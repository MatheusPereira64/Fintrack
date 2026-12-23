/**
 * "Apagar todos os dados": deixa o app como recém-instalado. Só o idioma
 * escolhido fica, para a tela inicial não abrir em outra língua.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';
import RNFS from 'react-native-fs';
import { getDatabase } from '../database/db';
import { useSettingsStore } from '../store/settingsStore';
import { listUserTables, SETTINGS_KEY } from './BackupService';
import { ReminderService } from './ReminderService';
import { WidgetService } from './WidgetService';
import { reloadStores } from './reloadStores';

const LANGUAGE_KEY = '@fintrack:language';
/** Dados do próprio app, não da pessoa: ficam ou são tratados à parte. */
const APP_TABLES = new Set(['banks', 'categories', 'user_settings']);

async function clearDatabase(): Promise<void> {
  const db = await getDatabase();
  const tables = (await listUserTables(db)).filter(name => !APP_TABLES.has(name));
  await db.executeSql('PRAGMA foreign_keys = OFF');
  try {
    await db.transaction(tx => {
      for (const table of [...tables, 'logs']) tx.executeSql(`DELETE FROM "${table}"`);
      tx.executeSql('DELETE FROM categories WHERE is_system = 0');
      tx.executeSql('DELETE FROM user_settings');
      tx.executeSql('INSERT INTO user_settings (id) VALUES (1)');
    });
  } finally {
    await db.executeSql('PRAGMA foreign_keys = ON');
  }
}

async function clearStorage(): Promise<void> {
  const { language } = useSettingsStore.getState().settings;
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.removeMany(keys.filter(k => k.startsWith('@fintrack') && k !== LANGUAGE_KEY));
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify({ language }));
}

/** Backups e exportações já compartilhados deixam uma cópia no cache. */
async function clearExportedFiles(): Promise<void> {
  const files = await RNFS.readDir(RNFS.CachesDirectoryPath);
  await Promise.all(files
    .filter(f => f.isFile() && /^fintrack.*\.(json|csv)$/i.test(f.name))
    .map(f => RNFS.unlink(f.path)));
}

export const ResetService = {
  async resetAll(): Promise<void> {
    // Antes de apagar as chaves: é nelas que estão os alarmes a cancelar.
    await ReminderService.sync([], false);
    // Avisos de banco que chegaram e ainda não foram lidos pelo app.
    await NativeModules.NotificationModule?.clearPendingNotifications?.();
    await clearDatabase();
    await clearStorage();
    await clearExportedFiles().catch(() => undefined);
    await WidgetService.update({ income: 0, expense: 0 });
    await reloadStores();
  },
};
