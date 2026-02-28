import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Alert,
  Linking, ScrollView, TextInput, Image,
  Platform, AppState, PermissionsAndroid,
} from 'react-native';
import RNFS from 'react-native-fs';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import SendIntentAndroid from 'react-native-send-intent';           // NEW
import { supabase } from '../lib/supabase';
const KNOWN_UPI_APPS = [
  { name: 'Google Pay',  packageName: 'com.google.android.apps.nbu.paisa.user', emoji: '🟢', bg: '#E8F5E9' },
  { name: 'PhonePe',     packageName: 'com.phonepe.app',                         emoji: '💜', bg: '#F3E5F5' },
  { name: 'Paytm',       packageName: 'net.one97.paytm',                         emoji: '🔵', bg: '#E3F2FD' },
  { name: 'BHIM',        packageName: 'in.org.npci.upiapp',                      emoji: '🟠', bg: '#FFF3E0' },
  { name: 'Amazon Pay',  packageName: 'com.amazon.mShop.android.shopping',       emoji: '🟡', bg: '#FFFDE7' },
];

export default function PaymentScreen({ route, navigation }) {
  const { billId, receiverId, amount, receiverName, receiverUPI, splitId } = route.params;

  const [transaction, setTransaction]       = useState(null);
  const [loading, setLoading]               = useState(false);
  const [upiUri, setUpiUri]                 = useState('');
  const [paymentMethod, setPaymentMethod]   = useState('upi');
  const [currentUser, setCurrentUser]       = useState(null);
  const [utrNumber, setUtrNumber]           = useState('');
  const [split, setSplit]                   = useState(null);
  const [downloadingQR, setDownloadingQR]   = useState(false);
  const [installedUPIApps, setInstalledUPIApps] = useState([]);   // NEW
  const [detectingApps, setDetectingApps]   = useState(true);     // NEW

  const appState    = useRef(AppState.currentState);
  const gpayOpened  = useRef(false);

  useEffect(() => {
    getCurrentUser();
    generateUPIURI();
    fetchSplitDetails();
    detectUPIApps();   // NEW
  }, []);

  // Detect return from UPI app
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (
        appState.current.match(/inactive|background/) &&
        nextAppState === 'active' &&
        gpayOpened.current
      ) {
        gpayOpened.current = false;
        Alert.alert(
          '👋 Back in SplitBuddy!',
          'Did you complete the payment?',
          [
            { text: '✅ Yes, Mark as Paid', onPress: () => setPaymentMethod('manual') },
            { text: 'Not yet', style: 'cancel' },
          ]
        );
      }
      appState.current = nextAppState;
    });
    return () => subscription.remove();
  }, []);

  // ─── NEW: Detect all installed UPI apps ──────────────────────────────────
  const detectUPIApps = async () => {
  setDetectingApps(true);
  try {
    const installed = [];
    for (const app of KNOWN_UPI_APPS) {
      try {
        // isAppInstalled uses Android PackageManager directly — reliable on all versions
        const isInstalled = await SendIntentAndroid.isAppInstalled(app.packageName);
        if (isInstalled) installed.push(app);
      } catch (e) {
        // skip this app if check fails
      }
    }
    setInstalledUPIApps(installed);
  } catch (error) {
    console.error('UPI app detection error:', error);
  } finally {
    setDetectingApps(false);
  }
};


  // ─── NEW: Open any detected UPI app by package name ──────────────────────
  const openUPIApp = async (app) => {
    gpayOpened.current = true;
    try {
      const wasOpened = await SendIntentAndroid.openApp(app.packageName);
      if (!wasOpened) {
        gpayOpened.current = false;
        Alert.alert(
          'Could Not Open',
          `${app.name} could not be opened. Try reinstalling it.`
        );
      }
    } catch (error) {
      gpayOpened.current = false;
      Alert.alert('Error', `Could not open ${app.name}: ${error.message}`);
    }
  };

  const getCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUser(user);
  };

  const fetchSplitDetails = async () => {
    const { data } = await supabase
      .from('bill_splits').select('*').eq('id', splitId).single();
    if (data) setSplit(data);
  };

  const generateUPIURI = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    try {
      const upiLink = `upi://pay?pa=${receiverUPI}&pn=${encodeURIComponent(receiverName)}&am=${amount}&cu=INR&tn=Bill-${billId.slice(0, 8)}`;
      setUpiUri(upiLink);
      const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(upiLink)}`;

      const { data: existingTransaction } = await supabase
        .from('transactions').select('*')
        .eq('bill_id', billId).eq('sender_id', user.id)
        .eq('receiver_id', receiverId).single();

      if (existingTransaction) {
        setTransaction(existingTransaction);
      } else {
        const { data: transactionData, error } = await supabase
          .from('transactions')
          .insert({
            bill_id: billId, sender_id: user.id, receiver_id: receiverId,
            amount: parseFloat(amount), status: 'pending',
            upi_uri: upiLink, qr_code_url: qrCodeUrl,
          })
          .select().single();
        if (!error) setTransaction(transactionData);
      }
    } catch (error) {
      console.error('generateUPIURI error:', error);
    }
  };

  // Download QR to Gallery
  const downloadQRCode = async () => {
    if (!transaction?.qr_code_url) {
      Alert.alert('Not Ready', 'QR Code is still generating. Please wait.');
      return;
    }
    setDownloadingQR(true);
    try {
      if (Platform.OS === 'android') {
        const permission =
          Platform.Version >= 33
            ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES
            : PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE;

        const alreadyGranted = await PermissionsAndroid.check(permission);
        if (!alreadyGranted) {
          const result = await PermissionsAndroid.request(permission, {
            title: 'Gallery Permission',
            message: 'SplitBuddy needs permission to save the QR to your Gallery.',
            buttonPositive: 'Allow',
            buttonNegative: 'Deny',
          });
          if (result !== PermissionsAndroid.RESULTS.GRANTED) {
            Alert.alert('Permission Denied', 'Cannot save without gallery permission.');
            setDownloadingQR(false);
            return;
          }
        }
      }

      const tempPath = `${RNFS.CachesDirectoryPath}/SplitBuddy_QR_${billId.slice(0, 8)}.png`;
      const downloadResult = await RNFS.downloadFile({
        fromUrl: transaction.qr_code_url,
        toFile: tempPath,
      }).promise;

      if (downloadResult.statusCode !== 200) {
        Alert.alert('Failed', 'Could not download QR. Please try again.');
        return;
      }

      await CameraRoll.save(`file://${tempPath}`, { type: 'photo', album: 'SplitBuddy' });
      await RNFS.unlink(tempPath).catch(() => {});

      Alert.alert(
        '✅ Saved to Gallery!',
        'QR saved in your Gallery under the "SplitBuddy" album.\n\nIn any UPI app → tap QR scanner → "Upload from Gallery" → open "SplitBuddy" album.',
        [{ text: 'Got it!' }]
      );
    } catch (error) {
      Alert.alert('Download Error', error.message);
    } finally {
      setDownloadingQR(false);
    }
  };

  const handleManualPaymentUpdate = async () => {
    setLoading(true);
    try {
      const { error: splitError } = await supabase
        .from('bill_splits')
        .update({ status: 'paid', paid_at: new Date().toISOString() })
        .eq('id', splitId);
      if (splitError) throw splitError;

      if (transaction?.id) {
        await supabase.from('transactions').update({
          status: 'completed',
          utr_number: utrNumber.trim() || null,
          completed_at: new Date().toISOString(),
        }).eq('id', transaction.id);
      }

      Alert.alert('Success!', 'Payment marked as completed!', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pay {receiverName}</Text>
      </View>

      <ScrollView style={styles.content}>
        {/* Amount Card */}
        <View style={styles.amountCard}>
          <Text style={styles.amountLabel}>Amount to Pay</Text>
          <Text style={styles.amount}>₹{parseFloat(amount).toFixed(2)}</Text>
          <Text style={styles.amountNote}>Pay to {receiverName}</Text>
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, paymentMethod === 'upi' && styles.tabActive]}
            onPress={() => setPaymentMethod('upi')}
          >
            <Text style={[styles.tabText, paymentMethod === 'upi' && styles.tabTextActive]}>
              UPI Payment
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, styles.tabLast, paymentMethod === 'manual' && styles.tabActive]}
            onPress={() => setPaymentMethod('manual')}
          >
            <Text style={[styles.tabText, paymentMethod === 'manual' && styles.tabTextActive]}>
              Manual Entry
            </Text>
          </TouchableOpacity>
        </View>

        {paymentMethod === 'upi' ? (
          <>
            {/* QR Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Scan QR Code</Text>
              <View style={styles.qrContainer}>
                {transaction?.qr_code_url ? (
                  <>
                    <Image
                      source={{ uri: transaction.qr_code_url }}
                      style={styles.qrImage}
                      resizeMode="contain"
                    />
                    <Text style={styles.qrNote}>
                      Scan with any UPI app
                    </Text>
                    <TouchableOpacity
                      style={[styles.downloadButton, downloadingQR && styles.buttonDisabled]}
                      onPress={downloadQRCode}
                      disabled={downloadingQR}
                    >
                      <Text style={styles.downloadButtonText}>
                        {downloadingQR ? '⏳ Downloading...' : '⬇️  Download QR to Gallery'}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <Text style={styles.loadingText}>Generating QR code...</Text>
                )}
              </View>
            </View>

            {/* ── UPI App Picker Section ── */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Open UPI App</Text>

              {detectingApps ? (
                <Text style={styles.loadingText}>🔍 Detecting UPI apps on your phone...</Text>
              ) : installedUPIApps.length === 0 ? (
                <View style={styles.noAppsCard}>
                  <Text style={styles.noAppsText}>
                    No UPI apps detected on this device.{'\n'}
                    Please install Google Pay, PhonePe, or Paytm.
                  </Text>
                </View>
              ) : (
                <>
                  <Text style={styles.appPickerNote}>
                    Select which app to open. After paying, come back and tap "Manual Entry" to confirm.
                  </Text>
                  <View style={styles.appGrid}>
                    {installedUPIApps.map((app) => (
                      <TouchableOpacity
                          key={app.packageName}
                      style={[styles.appCard, { backgroundColor: app.bg }]}
                      onPress={() => openUPIApp(app)}
                        >
                  <Text style={styles.appEmoji}>{app.emoji}</Text>
                  <Text style={styles.appName} numberOfLines={1}>{app.name}</Text>
                </TouchableOpacity>
                    ))}
              </View>

                </>
              )}
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>ℹ️</Text>
              <Text style={styles.infoText}>
                Download the QR → open your UPI app → tap QR scanner → upload from Gallery (SplitBuddy album) → pay → return here to mark as paid.
              </Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Confirm Payment</Text>
              <Text style={styles.manualNote}>
                Enter your UTR / Transaction ID to mark this payment as complete.
              </Text>
              <Text style={styles.inputLabel}>UTR / Transaction ID (Optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 407812345678"
                value={utrNumber}
                onChangeText={setUtrNumber}
              />
              <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleManualPaymentUpdate}
                disabled={loading}
              >
                <Text style={styles.buttonText}>
                  {loading ? 'Updating...' : 'Mark as Paid ✓'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>⚠️</Text>
              <Text style={styles.infoText}>
                Make sure you've completed the payment before marking it as paid.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F5F5' },
  header: {
    paddingTop: 50, paddingHorizontal: 20, paddingBottom: 20,
    backgroundColor: '#4CAF50', flexDirection: 'row', alignItems: 'center',
  },
  backButton: { color: 'white', fontSize: 16, marginRight: 20, fontWeight: '600' },
  headerTitle: { fontSize: 22, fontWeight: '700', color: 'white' },
  content: { flex: 1, padding: 20 },
  amountCard: {
    backgroundColor: '#4CAF50', borderRadius: 16, padding: 24,
    alignItems: 'center', marginBottom: 20, elevation: 4,
  },
  amountLabel: { color: '#fff', fontSize: 14, opacity: 0.9, marginBottom: 8 },
  amount: { color: '#fff', fontSize: 42, fontWeight: '700', marginBottom: 8 },
  amountNote: { color: '#fff', fontSize: 14, opacity: 0.8 },
  tabs: {
    flexDirection: 'row', marginBottom: 20, backgroundColor: '#fff',
    borderRadius: 12, overflow: 'hidden', elevation: 2,
  },
  tab: {
    flex: 1, paddingVertical: 14, alignItems: 'center',
    backgroundColor: '#fff', borderRightWidth: 1, borderRightColor: '#E0E0E0',
  },
  tabLast: { borderRightWidth: 0 },
  tabActive: { backgroundColor: '#4CAF50' },
  tabText: { color: '#666', fontSize: 15, fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  section: {
    backgroundColor: '#fff', borderRadius: 12,
    padding: 20, marginBottom: 16, elevation: 2,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 16, color: '#333' },
  qrContainer: {
    alignItems: 'center', padding: 16,
    backgroundColor: '#F9F9F9', borderRadius: 12,
  },
  qrImage: { width: 250, height: 250, marginBottom: 16 },
  qrNote: { fontSize: 13, color: '#666', textAlign: 'center', marginBottom: 16 },
  loadingText: { textAlign: 'center', color: '#999', fontSize: 14, padding: 20 },
  downloadButton: {
    backgroundColor: '#1976D2', borderRadius: 10,
    paddingVertical: 12, paddingHorizontal: 28, marginTop: 4,
  },
  downloadButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },

  // ── App Picker styles ──
  appPickerNote: {
    fontSize: 13, color: '#666', marginBottom: 16, lineHeight: 20,
  },
  appGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 12,
  },
  appCard: {
    width: '28%', backgroundColor: '#F5F5F5', borderRadius: 14,
    paddingVertical: 14, paddingHorizontal: 8,
    alignItems: 'center', elevation: 2,
    borderWidth: 1, borderColor: '#E8E8E8',
  },
  appEmoji: { fontSize: 36, marginBottom: 8 },
  appName: { fontSize: 11, fontWeight: '600', color: '#333', textAlign: 'center' },
  noAppsCard: {
    backgroundColor: '#FFF3E0', borderRadius: 10, padding: 16,
  },
  noAppsText: { fontSize: 14, color: '#E65100', textAlign: 'center', lineHeight: 22 },

  button: {
    backgroundColor: '#4CAF50', borderRadius: 12,
    paddingVertical: 16, alignItems: 'center', elevation: 3,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  manualNote: { fontSize: 14, color: '#666', marginBottom: 20, lineHeight: 20 },
  inputLabel: { fontSize: 14, fontWeight: '600', color: '#333', marginBottom: 8 },
  input: {
    borderWidth: 1, borderColor: '#E0E0E0', borderRadius: 10,
    paddingHorizontal: 16, paddingVertical: 14, marginBottom: 20,
    fontSize: 16, backgroundColor: '#FAFAFA',
  },
  infoCard: {
    flexDirection: 'row', backgroundColor: '#E3F2FD',
    padding: 16, borderRadius: 12, marginTop: 4, marginBottom: 16,
  },
  infoIcon: { fontSize: 20, marginRight: 12 },
  infoText: { flex: 1, fontSize: 13, color: '#1976D2', lineHeight: 20 },
});
