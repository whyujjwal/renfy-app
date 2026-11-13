/**
 * The curated tracks the API tests use. When the catalogue changes, change these two lines and nothing else:
 * LIBRARY_ID is any curated track; OTHER_LIBRARY_ID is a different one.
 */
import { libraryTrack } from "@renfy/content";

export const LIBRARY_ID = "econ";
export const OTHER_LIBRARY_ID = "js";

/** The code a learner's copy of LIBRARY_ID carries, from the track file. */
export const LIBRARY_CODE = libraryTrack(LIBRARY_ID)!.code;

/** The ids of its first two sections, as the tests tick them: the first is "1.1", the second is the one after it. */
export const FIRST_SECTION = libraryTrack(LIBRARY_ID)!.sections[0]!.id;
export const SECOND_SECTION = libraryTrack(LIBRARY_ID)!.sections[1]!.id;
