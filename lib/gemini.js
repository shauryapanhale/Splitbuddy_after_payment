import { GoogleGenerativeAI } from '@google/generative-ai';

const GEMINI_API_KEY = 'AIzaSyDAS8jfz-sACiy0DXIbgvoqajplCVLFmJ4';
const client = new GoogleGenerativeAI(GEMINI_API_KEY);


/**
 * Extract bill data from image using Gemini API
 * @param {string} base64Image - Base64 encoded image
 * @returns {Promise<{items: Array, total: number, cgst: number, sgst: number, tax: number}>}
 */
export const extractBillDataWithGemini = async (base64Image) => {
  try {
    console.log('🤖 Calling Gemini API for OCR and bill parsing...');

    const model = client.getGenerativeModel({ model: 'gemini-2.5-flash' });

    // Prepare the image for Gemini
    const imageParts = [
      {
        inlineData: {
          data: base64Image,
          mimeType: 'image/jpeg',
        },
      },
    ];

    const prompt = `You are an expert OCR and bill parsing system. Analyze this receipt/bill image and extract the following information in JSON format:

{
  "items": [
    {
      "name": "Item name",
      "price": 100.50,
      "quantity": 1
    }
  ],
  "subtotal": 100.50,
  "cgst": 9.00,
  "sgst": 9.00,
  "service_tax": 5.00,
  "total": 128.50
}

CRITICAL INSTRUCTIONS:
1. Extract ONLY line items with their names, quantities, and total prices per item
2. DO NOT include subtotal, total, CGST, SGST, service tax, or any other taxes as separate items
3. Extract CGST (Central GST) if present
4. Extract SGST (State GST) if present
5. Extract service tax if present (optional)
6. Extract the final total amount
7. For prices, remove currency symbols (₹, Rs, etc.) and return as numbers
8. Ensure prices are positive and reasonable
9. If an item appears multiple times, combine into one item with increased quantity
10. Set quantities to 1 if not explicitly stated
11. If quantity is shown as "2 x 50.00", set quantity=2, price=100.00
12. Ignore non-item lines (dates, addresses, payment methods, store info, etc.)
13. Return ONLY valid JSON, no markdown or extra text

Return ONLY the JSON object, nothing else.`;

    const result = await model.generateContent([...imageParts, prompt]);

    if (!result.response) {
      throw new Error('No response from Gemini API');
    }

    const responseText = result.response.text();
    console.log('📝 Gemini response received');

    // Parse the JSON response
    let billData = null;

    try {
      // Try to extract JSON from response (in case there's extra text)
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        billData = JSON.parse(jsonMatch[0]);
      } else {
        billData = JSON.parse(responseText);
      }
    } catch (e) {
      console.error('❌ Failed to parse Gemini response as JSON:', e.message);
      console.log('Response text:', responseText);
      throw new Error('Failed to parse OCR data. Please try again with a clearer image.');
    }

    // Validate and normalize the data
    const validatedData = validateAndNormalizeBillData(billData);

    console.log('✅ Bill data extracted successfully:', validatedData);
    return validatedData;
  } catch (error) {
    console.error('❌ Gemini API Error:', error.message);
    throw error;
  }
};

/**
 * Validate and normalize bill data from Gemini response
 * @param {object} data - Raw data from Gemini
 * @returns {object} Validated and normalized data
 */
const validateAndNormalizeBillData = (data) => {
  // Ensure items array exists
  const items = (data.items || [])
    .filter((item) => {
      // Filter out invalid items
      return (
        item.name &&
        typeof item.name === 'string' &&
        item.name.trim().length > 0 &&
        item.price &&
        typeof item.price === 'number' &&
        item.price > 0 &&
        item.price < 10000000
      );
    })
    .map((item, index) => ({
      id: `item_${Date.now()}_${index}`,
      name: item.name.trim(),
      price: Math.round(item.price * 100) / 100, // Round to 2 decimals
      quantity: Math.max(1, Math.floor(item.quantity || 1)),
      tax: item.tax ? Math.round(item.tax * 100) / 100 : 0,
    }));

  // Get totals
  const subtotal = data.subtotal || items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const cgst = Math.max(0, data.cgst || 0);
  const sgst = Math.max(0, data.sgst || 0);
  const service_tax = Math.max(0, data.service_tax || 0);
  const tax = Math.max(0, data.tax || cgst + sgst + service_tax);
  const total = Math.max(0, data.total || subtotal + tax);

  // Validate totals
  const calculatedTotal = subtotal + tax;
  const finalTotal = Math.abs(total - calculatedTotal) < 1 ? total : calculatedTotal;

  return {
    items,
    subtotal: Math.round(subtotal * 100) / 100,
    cgst: Math.round(cgst * 100) / 100,
    sgst: Math.round(sgst * 100) / 100,
    service_tax: Math.round(service_tax * 100) / 100,
    tax: Math.round(tax * 100) / 100,
    total: Math.round(finalTotal * 100) / 100,
  };
};

/**
 * Extract text from image using Gemini API (basic OCR)
 * @param {string} base64Image - Base64 encoded image
 * @returns {Promise<string>} Extracted text
 */
export const extractTextWithGemini = async (base64Image) => {
  try {
    console.log('🔍 Extracting text from image...');

    const model = client.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const imageParts = [
      {
        inlineData: {
          data: base64Image,
          mimeType: 'image/jpeg',
        },
      },
    ];

    const prompt = 'Extract and return all text visible in this image. Include every word, number, and symbol.';

    const result = await model.generateContent([...imageParts, prompt]);

    if (!result.response) {
      throw new Error('No response from Gemini API');
    }

    const text = result.response.text();
    console.log('✅ Text extracted successfully');
    return text;
  } catch (error) {
    console.error('❌ Text extraction error:', error.message);
    throw error;
  }
};
