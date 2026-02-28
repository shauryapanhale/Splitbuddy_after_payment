import React, { useState, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Image, Alert, ActivityIndicator,
} from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { WebView } from 'react-native-webview';
import { extractBillDataWithOCR } from '../lib/ocr';
import { PROCESSOR_HTML } from '../lib/imagePreprocessor';

export default function CaptureReceiptScreen({ route, navigation }) {
  const { groupId, groupName, splitType } = route.params;

  const [imageUri, setImageUri]         = useState(null);
  const [imageBase64, setImageBase64]   = useState(null);
  const [loading, setLoading]           = useState(false);
  const [loadingMsg, setLoadingMsg]     = useState('');
  const [webViewReady, setWebViewReady] = useState(false);

  const processorRef       = useRef(null);
  const pendingResolveRef  = useRef(null);
  const processingTimeout  = useRef(null);

  // ── Image Processor: sends base64 to hidden WebView, gets back processed base64
  const processImageBeforeOCR = (base64) => {
    return new Promise((resolve) => {
      if (!webViewReady || !processorRef.current) {
        console.log('⚠️ WebView not ready, skipping preprocessing');
        resolve(base64);
        return;
      }

      pendingResolveRef.current = resolve;

      // Fallback: if WebView takes too long, use the original image
      processingTimeout.current = setTimeout(() => {
        if (pendingResolveRef.current) {
          console.log('⚠️ Processing timed out, using original image');
          pendingResolveRef.current(base64);
          pendingResolveRef.current = null;
        }
      }, 20000);

      // Send base64 image TO the WebView for processing
      processorRef.current.postMessage(base64);
    });
  };

  const handleCamera = () => {
    const options = {
      mediaType: 'photo', quality: 0.7,
      maxWidth: 1200, maxHeight: 1200,
      includeBase64: true, saveToPhotos: false,
    };
    launchCamera(options, (response) => {
      if (response.didCancel) return;
      if (response.errorCode) { Alert.alert('Camera Error', 'Please enable camera permissions'); return; }
      if (response.assets?.[0]) {
        setImageUri(response.assets[0].uri);
        setImageBase64(response.assets[0].base64);
      }
    });
  };

  const handleGallery = () => {
    const options = {
      mediaType: 'photo', quality: 0.7,
      maxWidth: 1200, maxHeight: 1200,
      includeBase64: true,
    };
    launchImageLibrary(options, (response) => {
      if (response.didCancel) return;
      if (response.errorCode) { Alert.alert('Error', 'Failed to select image'); return; }
      if (response.assets?.[0]) {
        setImageUri(response.assets[0].uri);
        setImageBase64(response.assets[0].base64);
      }
    });
  };

  const handleSubmit = async () => {
    if (!imageUri || !imageBase64) {
      Alert.alert('Error', 'Please capture an image first');
      return;
    }
    setLoading(true);
    try {
      // ── Step A: Preprocess the image ───────────────────────────────────────
      setLoadingMsg('🔧 Enhancing image quality...');
      const processedBase64 = await processImageBeforeOCR(imageBase64);

      // ── Step B: Send to OCR.Space ──────────────────────────────────────────
      setLoadingMsg('🔍 Extracting bill items...');
      const billData   = await extractBillDataWithOCR(processedBase64);
      const parsedData = parseReceiptText(billData);

      setLoading(false);

      if (parsedData.items.length === 0 || parsedData.total === 0) {
        Alert.alert(
          'No Items Found',
          'Could not extract items. The receipt might be unclear. Try manual entry?',
          [
            { text: 'Manual Entry', onPress: () => navigation.replace('AddByAmount', { groupId, groupName, splitType }) },
            { text: 'Retry', onPress: () => setImageUri(null) },
          ]
        );
        return;
      }

      Alert.alert(
        '✅ Success!',
        `Found ${parsedData.items.length} items\nTotal: ₹${parsedData.total.toFixed(2)}\n\nReview and assign members?`,
        [{
          text: 'Review Items',
          onPress: () => navigation.navigate('MatchItems', {
            groupId, groupName, splitType,
            items: parsedData.items, total: parsedData.total,
            cgst: parsedData.cgst || 0, sgst: parsedData.sgst || 0,
            service_tax: parsedData.service_tax || 0,
            discount: parsedData.discount || 0,
            packing_charge: parsedData.packing_charge || 0,
            delivery_fee: parsedData.delivery_fee || 0,
          }),
        }]
      );
    } catch (error) {
      setLoading(false);
      Alert.alert(
        'Extraction Failed',
        'Could not read the receipt.\n• Image may be blurry\n• Poor lighting\n• Text too small\n\nTry again or enter manually.',
        [
          { text: 'Manual Entry', onPress: () => navigation.replace('AddByAmount', { groupId, groupName, splitType }) },
          { text: 'Try Again', onPress: () => setImageUri(null) },
        ]
      );
    }
  };

  const parseReceiptText = (billData) => {
    if (!billData || !billData.items || billData.items.length === 0) {
      return { items: [], total: 0, cgst: 0, sgst: 0, tax: 0 };
    }
    return {
      items: billData.items, total: billData.total,
      cgst: billData.cgst || 0, sgst: billData.sgst || 0,
      service_tax: billData.service_tax || 0,
      discount: billData.discount || 0,
      packing_charge: billData.packing_charge || 0,
      delivery_fee: billData.delivery_fee || 0,
    };
  };

  return (
    <View style={styles.container}>

      {/* ── Hidden WebView Image Processor (position absolute = no layout space) */}
      <View style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
        <WebView
          ref={processorRef}
          source={{ html: PROCESSOR_HTML }}
          style={{ width: 1, height: 1 }}
          javaScriptEnabled={true}
          onLoad={() => {
            setWebViewReady(true);
            console.log('✅ Image processor ready');
          }}
          onMessage={(event) => {
            if (processingTimeout.current) clearTimeout(processingTimeout.current);
            const raw = event.nativeEvent.data;
            if (!pendingResolveRef.current) return;
            try {
              const parsed = JSON.parse(raw);
              if (parsed.error) console.error('❌ Processor error:', parsed.error);
            } catch {
              console.log('✅ Image processing complete');
              pendingResolveRef.current(raw);
              pendingResolveRef.current = null;
            }
          }}
          scrollEnabled={false}
        />
      </View>

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Scan Receipt</Text>
      </View>

      {/* ── Content ──────────────────────────────────────────────────────── */}
      <View style={styles.content}>
        {imageUri ? (
          <View style={styles.imageContainer}>
            <Text style={styles.previewLabel}>Preview</Text>
            <Image source={{ uri: imageUri }} style={styles.image} />
            <TouchableOpacity
              style={styles.retakeButton}
              onPress={() => { setImageUri(null); setImageBase64(null); }}
            >
              <Text style={styles.retakeText}>📷 Retake</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.instructionBox}>
              <Text style={styles.instructionEmoji}>🧾</Text>
              <Text style={styles.title}>AI Bill Scanner</Text>
              <Text style={styles.subtitle}>
                OCR with auto image enhancement{'\n'}Take a clear, well-lit photo
              </Text>
            </View>

            <TouchableOpacity style={styles.optionCard} onPress={handleCamera}>
              <Text style={styles.optionIcon}>📷</Text>
              <View style={styles.optionTextContainer}>
                <Text style={styles.optionTitle}>Take Photo</Text>
                <Text style={styles.optionSubtitle}>Use camera</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.optionCard} onPress={handleGallery}>
              <Text style={styles.optionIcon}>🖼️</Text>
              <View style={styles.optionTextContainer}>
                <Text style={styles.optionTitle}>Choose from Gallery</Text>
                <Text style={styles.optionSubtitle}>Select photo</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.skipButton}
              onPress={() => navigation.replace('AddByAmount', { groupId, groupName, splitType })}
            >
              <Text style={styles.skipButtonText}>⏭️ Skip - Enter Manually</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* ── Submit Button ─────────────────────────────────────────────────── */}
      {imageUri && (
        <TouchableOpacity
          style={styles.submitButton}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color="white" />
              <Text style={styles.loadingText}>{loadingMsg}</Text>
            </View>
          ) : (
            <Text style={styles.submitButtonText}>✨ Extract Bill Items</Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );

}

const styles = StyleSheet.create({
  container:          { flex: 1, backgroundColor: '#F5F5F5' },
  header:             { backgroundColor: '#4CAF50', padding: 20, paddingTop: 50, flexDirection: 'row', alignItems: 'center' },
  backButton:         { color: 'white', fontSize: 16, marginRight: 20, fontWeight: '600' },
  headerTitle:        { color: 'white', fontSize: 22, fontWeight: 'bold' },
  content:            { flex: 1, padding: 20 },
  instructionBox:     { backgroundColor: 'white', borderRadius: 16, padding: 24, marginBottom: 24, alignItems: 'center', elevation: 3 },
  instructionEmoji:   { fontSize: 48, marginBottom: 12 },
  title:              { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  subtitle:           { fontSize: 13, color: '#666', textAlign: 'center', lineHeight: 20 },
  optionCard:         { backgroundColor: 'white', borderRadius: 16, padding: 20, marginBottom: 16, flexDirection: 'row', alignItems: 'center', elevation: 4 },
  optionIcon:         { fontSize: 48, marginRight: 16 },
  optionTextContainer:{ flex: 1 },
  optionTitle:        { fontSize: 18, fontWeight: 'bold', color: '#333', marginBottom: 4 },
  optionSubtitle:     { fontSize: 14, color: '#666' },
  skipButton:         { marginTop: 16, padding: 16, alignItems: 'center' },
  skipButtonText:     { color: '#4CAF50', fontSize: 16, fontWeight: '600' },
  imageContainer:     { flex: 1, alignItems: 'center' },
  previewLabel:       { fontSize: 16, fontWeight: 'bold', marginBottom: 12, color: '#333' },
  image:              { width: '100%', height: '80%', borderRadius: 12, resizeMode: 'contain', backgroundColor: '#000' },
  retakeButton:       { marginTop: 16, paddingVertical: 12, paddingHorizontal: 32, backgroundColor: '#FF5252', borderRadius: 8 },
  retakeText:         { color: 'white', fontSize: 16, fontWeight: '600' },
  submitButton:       { backgroundColor: '#4CAF50', margin: 20, padding: 18, borderRadius: 12, alignItems: 'center' },
  submitButtonText:   { color: 'white', fontSize: 18, fontWeight: 'bold' },
  loadingContainer:   { flexDirection: 'row', alignItems: 'center' },
  loadingText:        { color: 'white', fontSize: 15, marginLeft: 12 },
});
