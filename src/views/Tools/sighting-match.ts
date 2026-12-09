import type { SightingPersonRef } from "../../shared/utils/instance-sightings";

type SightingMatch = {
  query: string;
  person: string;
};

type TextPart = {
  text: string;
  isMatch: boolean;
};

function containsText(text: string, needle: string): boolean {
  const wanted = needle.trim().toLowerCase();
  return wanted.length > 0 && text.toLowerCase().includes(wanted);
}

function isPersonMatch(person: SightingPersonRef, match: SightingMatch): boolean {
  const query = match.query.trim();
  if (query && (person.userId === query || containsText(person.displayName, query))) {
    return true;
  }
  const target = match.person.trim();
  if (!target) {
    return false;
  }
  return person.userId === target || containsText(person.displayName, target);
}

function sortPeopleForMatch(people: readonly SightingPersonRef[], match: SightingMatch): SightingPersonRef[] {
  const rank = (person: SightingPersonRef) => (isPersonMatch(person, match) ? 0 : person.isFriend ? 1 : 2);
  return people
    .map((person, index) => ({ person, index, rank: rank(person) }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map((entry) => entry.person);
}

function highlightParts(text: string, needle: string): TextPart[] {
  const wanted = needle.trim().toLowerCase();
  const folded = text.toLowerCase();
  if (!wanted || folded.length !== text.length || !folded.includes(wanted)) {
    return text ? [{ text, isMatch: false }] : [];
  }
  const parts: TextPart[] = [];
  let start = 0;
  let found = folded.indexOf(wanted);
  while (found !== -1) {
    if (found > start) {
      parts.push({ text: text.slice(start, found), isMatch: false });
    }
    parts.push({ text: text.slice(found, found + wanted.length), isMatch: true });
    start = found + wanted.length;
    found = folded.indexOf(wanted, start);
  }
  if (start < text.length) {
    parts.push({ text: text.slice(start), isMatch: false });
  }
  return parts;
}

export { containsText, highlightParts, isPersonMatch, sortPeopleForMatch };
export type { SightingMatch, TextPart };
