import { redirect } from "next/navigation";

// The D2L course moved to /courses/d2l when Renfy learned other courses.
export default function CourseRoute() {
	redirect("/courses/d2l");
}
