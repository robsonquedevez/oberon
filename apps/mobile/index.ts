// O sistema pode acordar o app só para entregar uma localização, sem abrir nenhuma tela.
// Por isso as tarefas são registradas antes de tudo.
import './src/device/background-sync';
import './src/device/tracking';
import 'expo-router/entry';
