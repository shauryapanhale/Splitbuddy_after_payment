import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { supabase } from '../lib/supabase';

export default function UPISetupScreen({ navigation, route }) {
  const [upiId, setUpiId] = useState('');
  const [loading, setLoading] = useState(false);

  const validateUPI = (upi) => {
    // VPA format: username@bankname
    const upiRegex = /^[a-zA-Z0-9.\-_]*@[a-zA-Z]{4,}$/;
    return upiRegex.test(upi);
  };

  const handleSaveUPI = async () => {
    if (!upiId.trim()) {
      Alert.alert('Error', 'Please enter your UPI ID');
      return;
    }

    if (!validateUPI(upiId)) {
      Alert.alert('Invalid UPI', 'Please enter valid UPI (e.g., yourname@okaxis)');
      return;
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      const { error } = await supabase
        .from('users')
        .update({
          upi_id: upiId.toLowerCase(),
          upi_setup_complete: true,
        })
        .eq('id', user.id);

      if (error) throw error;

      Alert.alert('Success', 'UPI ID saved successfully!');
      navigation.replace('Home');
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Setup Your UPI</Text>
        <Text style={styles.subtitle}>
          Enter your VPA to receive P2P payments
        </Text>
      </View>

      <View style={styles.content}>
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Virtual Payment Address (VPA)</Text>
          <TextInput
            style={styles.input}
            placeholder="yourname@okaxis"
            placeholderTextColor="#999"
            value={upiId}
            onChangeText={setUpiId}
            autoCapitalize="none"
            keyboardType="default"
          />
          <Text style={styles.info}>
            Format: yourname@bankname (e.g., john@okaxis, mobile@ybl)
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleSaveUPI}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Saving...' : 'Save & Continue'}
          </Text>
        </TouchableOpacity>

        <Text style={styles.disclaimer}>
          Your UPI ID will be used securely to receive payments from group members.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    paddingTop: 40,
    paddingHorizontal: 20,
    paddingBottom: 20,
    backgroundColor: '#FFFFFF',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 8,
    color: '#333',
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
  },
  content: {
    padding: 20,
    flex: 1,
  },
  inputContainer: {
    marginBottom: 30,
    marginTop: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    color: '#333',
  },
  input: {
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 8,
  },
  info: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  button: {
    backgroundColor: '#4CAF50',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  disclaimer: {
    fontSize: 12,
    color: '#999',
    marginTop: 20,
    textAlign: 'center',
    lineHeight: 18,
  },
});
