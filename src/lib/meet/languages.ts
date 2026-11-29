export type MeetLanguage = {
	code: string;
	speechLocale: string;
	label: string;
};

export const MEET_LANGUAGES: MeetLanguage[] = [
	{ code: "en", speechLocale: "en-US", label: "English" },
	{ code: "ar", speechLocale: "ar-SA", label: "Arabic (العربية)" },
	{ code: "hi", speechLocale: "hi-IN", label: "Hindi (हिन्दी)" },
	{ code: "ur", speechLocale: "ur-PK", label: "Urdu (اردو)" },
	{ code: "es", speechLocale: "es-ES", label: "Spanish (Español)" },
	{ code: "fr", speechLocale: "fr-FR", label: "French (Français)" },
	{ code: "de", speechLocale: "de-DE", label: "German (Deutsch)" },
	{ code: "zh", speechLocale: "zh-CN", label: "Chinese (中文)" },
	{ code: "ja", speechLocale: "ja-JP", label: "Japanese (日本語)" },
	{ code: "ko", speechLocale: "ko-KR", label: "Korean (한국어)" },
	{ code: "pt", speechLocale: "pt-BR", label: "Portuguese (Português)" },
	{ code: "tr", speechLocale: "tr-TR", label: "Turkish (Türkçe)" },
	{ code: "ru", speechLocale: "ru-RU", label: "Russian (Русский)" },
	{ code: "it", speechLocale: "it-IT", label: "Italian (Italiano)" },
	{ code: "id", speechLocale: "id-ID", label: "Indonesian (Bahasa)" },
];

export function getSpeechLocale(code: string): string {
	return MEET_LANGUAGES.find((l) => l.code === code)?.speechLocale ?? "en-US";
}

export function getLanguageLabel(code: string): string {
	return MEET_LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();
}
