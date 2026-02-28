import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';

export default function AddBillScreen({ route, navigation }) {
  const { groupId, groupName } = route.params;

  const handleCustomSplit = () => {
    navigation.navigate('BillSplitType', { 
      groupId, 
      groupName, 
      splitType: 'custom' 
    });
  };

  const handleEqualSplit = () => {
  navigation.navigate('EqualSplit', {  // Changed from 'AddByAmount' to 'EqualSplit'
    groupId,
    groupName,
  });
};


  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add Bill</Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.title}>How do you want to split?</Text>
        
        <TouchableOpacity 
          style={styles.optionCard}
          onPress={handleCustomSplit}
        >
          <Text style={styles.optionIcon}>🎯</Text>
          <View style={styles.optionInfo}>
            <Text style={styles.optionTitle}>Custom Split</Text>
            <Text style={styles.optionDescription}>
              Assign specific items to specific members
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.optionCard}
          onPress={handleEqualSplit}
        >
          <Text style={styles.optionIcon}>⚖️</Text>
          <View style={styles.optionInfo}>
            <Text style={styles.optionTitle}>Equal Split</Text>
            <Text style={styles.optionDescription}>
              Divide the amount equally among selected members
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  header: {
    backgroundColor: '#4CAF50',
    padding: 20,
    paddingTop: 50,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    color: 'white',
    fontSize: 16,
    marginRight: 20,
  },
  headerTitle: {
    color: 'white',
    fontSize: 22,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 30,
    textAlign: 'center',
  },
  optionCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 24,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  optionIcon: {
    fontSize: 48,
    marginRight: 20,
  },
  optionInfo: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  optionDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
});
