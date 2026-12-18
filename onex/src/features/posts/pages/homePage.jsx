import { useEffect, useState } from "react";
import HomeHero from "@/features/posts/components/Home/components/HomeHero";
import HomeContent from "@/features/posts/components/Home/components/HomeContent";
import PolicyToast from "@/shared/components/Toasts/HomeToasts/PolicyToast.jsx";
import AgeRequirementToast from "@/shared/components/Toasts/HomeToasts/AgeRequirementToast.jsx";
import AdvertisementSlot from "@/shared/components/AdvertisementSlot";
import api from "@/shared/utils/api";

export default function HomePage() {
  const [user, setUser] = useState(null);
  const [showPolicyToast, setShowPolicyToast] = useState(false);
  const [showAgeToast, setShowAgeToast] = useState(false);
  const [advertisements, setAdvertisements] = useState({ header: null, sidebar: null });

  useEffect(() => {
    const storedUser = localStorage.getItem("user");

    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        setUser(null);
      }
    }

    setShowPolicyToast(true);
  }, []);

  useEffect(() => {
    let active = true;
    api.get("/advertisements/homepage")
      .then(({ data }) => {
        if (active) {
          setAdvertisements(data?.data || { header: null, sidebar: null });
        }
      })
      .catch((error) => {
        console.error("Failed to load homepage advertisements:", error);
      });

    return () => {
      active = false;
    };
  }, []);

  const handlePolicyOk = () => {
    setShowPolicyToast(false);

    setTimeout(() => {
      setShowAgeToast(true);
    }, 500);
  };

  const handleAgeOk = () => {
    setShowAgeToast(false);
  };

  return (
    <>
      {/* <HomeHero /> */}

      {advertisements.header && (
        <div className="bg-white px-4 pt-4">
          <AdvertisementSlot advertisement={advertisements.header} placement="header" />
        </div>
      )}

      <HomeContent user={user} sidebarAdvertisement={advertisements.sidebar} />

      {showPolicyToast && (
        <PolicyToast onOk={handlePolicyOk} />
      )}

      {showAgeToast && (
        <AgeRequirementToast onOk={handleAgeOk} />
      )}
    </>
  );
}
