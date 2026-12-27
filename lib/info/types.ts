export interface InfoItem {
  label?: string;
  text: string;
}

export interface InfoSection {
  title: string;
  /** A text is a paragraph, a list is a list. */
  body: (string | InfoItem[])[];
}

/** The public pages keep their text here and not in lib/i18n/messages.ts, which every visitor downloads. */
export interface InfoPage {
  title: string;
  updated?: string;
  intro: string[];
  sections: InfoSection[];
}
