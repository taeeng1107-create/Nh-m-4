import { db } from '../firebase';
import { collection, addDoc, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
import { FAMOUS_LOCATIONS } from '../constants';

export const seedFamousLocations = async () => {
  try {
    console.log("Checking for famous locations to seed...");
    for (const loc of FAMOUS_LOCATIONS) {
      const q = query(collection(db, 'locations'), where('name', '==', loc.name));
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        console.log(`Seeding: ${loc.name}`);
        await addDoc(collection(db, 'locations'), {
          ...loc,
          createdAt: serverTimestamp()
        });
      }
    }
    console.log("Seeding check complete!");
  } catch (error) {
    console.error("Error seeding locations:", error);
  }
};
