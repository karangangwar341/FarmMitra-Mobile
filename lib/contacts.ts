import {
  Contact,
  ContactField,
  ContactsSortOrder,
  getPermissionsAsync,
  requestPermissionsAsync,
} from 'expo-contacts';
import * as LegacyContacts from 'expo-contacts/legacy';

export interface SimpleContact {
  id: string;
  name: string;
  phone: string;
}

export interface FetchContactsResult {
  granted: boolean;
  contacts: SimpleContact[];
  error?: string;
}

let cachedPhoneContacts: SimpleContact[] | null = null;

/**
 * Strips non-digits and keeps the rightmost 10 digits for Indian mobile numbers.
 */
export function normalizeIndianPhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

function pickBestPhone(rawNumbers: (string | undefined)[]): string {
  const candidates = rawNumbers
    .map((n) => (n ? normalizeIndianPhone(n) : ''))
    .filter((n) => n.length >= 7);

  if (candidates.length === 0) return '';
  // Prefer 10-digit mobile numbers over shorter landline/USSD codes
  const tenDigit = candidates.find((n) => n.length === 10);
  return tenDigit || candidates[0];
}

export function getCachedPhoneContacts(): SimpleContact[] {
  return cachedPhoneContacts || [];
}

/**
 * Checks whether Contacts permission is already granted without prompting.
 */
export async function hasContactsPermission(): Promise<boolean> {
  try {
    const res = await getPermissionsAsync();
    return res.status === 'granted';
  } catch {
    return false;
  }
}

/**
 * Fetches phonebook contacts using the Expo SDK 56 Contact class API,
 * falling back to expo-contacts/legacy if needed.
 */
export async function fetchPhoneContacts(options?: {
  forceRefresh?: boolean;
  requestPermission?: boolean;
}): Promise<FetchContactsResult> {
  const forceRefresh = options?.forceRefresh ?? false;
  const shouldRequest = options?.requestPermission ?? true;

  if (!forceRefresh && cachedPhoneContacts && cachedPhoneContacts.length > 0) {
    return { granted: true, contacts: cachedPhoneContacts };
  }

  try {
    let { status } = await getPermissionsAsync();
    if (status !== 'granted') {
      if (!shouldRequest) {
        return { granted: false, contacts: [] };
      }
      const req = await requestPermissionsAsync();
      status = req.status;
    }

    if (status !== 'granted') {
      return { granted: false, contacts: [] };
    }

    const seenPhones = new Set<string>();
    const cleaned: SimpleContact[] = [];

    try {
      const details = await Contact.getAllDetails(
        [
          ContactField.FULL_NAME,
          ContactField.GIVEN_NAME,
          ContactField.FAMILY_NAME,
          ContactField.PHONES,
        ],
        { sortOrder: ContactsSortOrder.GivenName }
      );

      for (const c of details) {
        const name = (
          c.fullName ||
          [c.givenName, c.familyName].filter(Boolean).join(' ')
        ).trim();
        const phone = pickBestPhone((c.phones || []).map((p) => p.number));
        if (!name || !phone || seenPhones.has(phone)) continue;
        seenPhones.add(phone);
        cleaned.push({ id: c.id || phone, name, phone });
      }
    } catch {
      // Fallback to expo-contacts/legacy module for older Android OEM providers
      const { data } = await LegacyContacts.getContactsAsync({
        fields: [LegacyContacts.Fields.Name, LegacyContacts.Fields.PhoneNumbers],
        sort: LegacyContacts.SortTypes.FirstName,
        pageSize: 0,
      });

      for (const c of data) {
        const name = (c.name || '').trim();
        const phone = pickBestPhone((c.phoneNumbers || []).map((p) => p.number));
        if (!name || !phone || seenPhones.has(phone)) continue;
        seenPhones.add(phone);
        cleaned.push({ id: c.id || phone, name, phone });
      }
    }

    cleaned.sort((a, b) => a.name.localeCompare(b.name));
    cachedPhoneContacts = cleaned;
    return { granted: true, contacts: cleaned };
  } catch (err: any) {
    return {
      granted: true,
      contacts: [],
      error: err?.message || 'Could not read phone contacts',
    };
  }
}
