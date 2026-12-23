import { configure } from "@testing-library/react";

// The first visit to a page loads its code, which takes longer than the usual second on a busy computer.
configure({ asyncUtilTimeout: 4000 });
