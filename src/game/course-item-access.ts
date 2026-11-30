import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase";
import {
  courseItemKey,
  parseCourseItems,
  type CourseItem,
} from "./courses";

type CourseAccessPatch = {
  name?: string;
  description?: string;
  ownerName?: string;
  items?: CourseItem[];
  sharedWith?: string[];
  isPublic?: boolean;
  linkAccess?: boolean;
};

export async function syncCourseItemAccess(
  ownerUID: string,
  courseId: string,
  additionalItems: readonly CourseItem[] = [],
  coursePatch?: CourseAccessPatch
) {
  const courses = await getDocs(
    query(collection(db, "courses"), where("ownerUID", "==", ownerUID))
  );
  const touched = new Map<string, CourseItem>();

  courses.docs.forEach((course) => {
    if (course.id !== courseId) return;
    parseCourseItems(course.data().items).forEach((item) => {
      touched.set(courseItemKey(item), item);
    });
  });
  additionalItems.forEach((item) => touched.set(courseItemKey(item), item));

  if (touched.size === 0 && !coursePatch) return;

  const batch = writeBatch(db);
  let updateCount = 0;
  const resourceSnapshots = await Promise.all(
    Array.from(touched.values(), (item) =>
      getDoc(doc(db, item.type === "note" ? "notebooks" : "localProblems", item.id))
    )
  );

  Array.from(touched.values()).forEach((item, index) => {
    const snapshot = resourceSnapshots[index];
    if (!snapshot.exists()) return;

    const itemKey = courseItemKey(item);
    const readers = new Set<string>();
    let publicAccess = false;
    let linkAccess = false;

    courses.docs.forEach((course) => {
      const currentData: Record<string, unknown> = {
        ...course.data(),
        ...(course.id === courseId ? coursePatch : {}),
      };
      const courseItems = parseCourseItems(currentData.items);
      if (!courseItems.some((candidate) => courseItemKey(candidate) === itemKey)) return;

      const sharedWith = currentData.sharedWith;
      if (Array.isArray(sharedWith)) {
        sharedWith.forEach((uid) => {
          if (typeof uid === "string") readers.add(uid);
        });
      }
      if (currentData.isPublic === true) publicAccess = true;
      if (currentData.linkAccess === true) linkAccess = true;
    });

    batch.update(snapshot.ref, {
      courseReaders: Array.from(readers),
      coursePublicAccess: publicAccess,
      courseLinkAccess: linkAccess,
    });
    updateCount += 1;
  });

  if (coursePatch) {
    batch.update(doc(db, "courses", courseId), coursePatch);
    updateCount += 1;
  }
  if (updateCount > 0) await batch.commit();
}
