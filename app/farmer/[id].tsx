import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import FarmerLedgerPane from '../../components/FarmerLedgerPane';

export default function FarmerLedgerScreen() {
  const router = useRouter();
  const { id: farmerId } = useLocalSearchParams<{ id: string }>();

  return (
    <SafeAreaView style={styles.container}>
      <FarmerLedgerPane
        farmerId={farmerId}
        onBack={() => router.push('/(tabs)/farmers')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
});
