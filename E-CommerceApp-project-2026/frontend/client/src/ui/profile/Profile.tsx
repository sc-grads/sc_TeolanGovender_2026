
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { config } from "../../../config";
import AddressSelector from "./AddressSelector";
import ProfileMenu from "../account/ProfileMenu";

const Profile = () => {
  const navigate = useNavigate();

  const [first_name, setFirstName] = useState("");
  const [last_name, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");

  const [message, setMessage] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [showResetConfirmation, setShowResetConfirmation] = useState(false);

  const [isLoggedIn, setIsLoggedIn] = useState(true);

  const fetchProfile = async () => {
    const token = localStorage.getItem("access_token");

    if (!token) {
      setIsLoggedIn(false);
      return;
    }

    const response = await fetch(`${config.baseUrl}/profile`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      localStorage.removeItem("user");
      window.dispatchEvent(new Event("authChange"));

      setIsLoggedIn(false);
      return;
    }

    const data = await response.json();

    setFirstName(data.first_name);
    setLastName(data.last_name);
    setEmail(data.email);
    setPhoneNumber(data.phone_number || "");
    setIsLoggedIn(true);
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleResetMemory = async () => {
    setShowResetConfirmation(false);
    setIsResetting(true);
    setResetMessage("");

    try {
      const token = localStorage.getItem("access_token");

      if (!token) {
        throw new Error("You must be logged in to reset chatbot memory.");
      }

      const response = await fetch(`${config.baseUrl}/chat/reset`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.message || "Could not reset chatbot memory."
        );
      }

      // Remove locally stored authenticated conversation IDs.
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith("chatbot_conversation_user_")) {
          localStorage.removeItem(key);
        }
      });

      // Notify the chatbot that its memory has been reset.
      window.dispatchEvent(new Event("chatbotMemoryReset"));

      setResetMessage(
        "Your chatbot memory has been successfully reset."
      );

    } catch (error) {
      setResetMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while resetting chatbot memory."
      );
    } finally {
      setIsResetting(false);
    }
  };

  if (!isLoggedIn) {
    return (
      <div className="max-w-2xl mx-auto p-5">
        <h1 className="text-2xl font-bold mb-6">My Profile</h1>

        <div className="border-2 border-slate-500 rounded-xl p-8 flex justify-center">
          <ProfileMenu asCard />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-5">
      <h1 className="text-2xl font-bold mb-6">My Profile</h1>

      {message && (
        <p className="mb-5 text-green-600">
          {message}
        </p>
      )}

      {/* personal details */}
      <div className="border-2 border-slate-500 rounded-lg p-4 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold">Personal Details</h2>

          <button
            type="button"
            onClick={() => navigate("/update-profile")}
            className="text-sky-600 hover:underline"
          >
            Update Details
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <p className="text-sm text-gray-500">First Name</p>
            <p className="font-medium">{first_name}</p>
          </div>

          <div>
            <p className="text-sm text-gray-500">Last Name</p>
            <p className="font-medium">{last_name}</p>
          </div>

          <div>
            <p className="text-sm text-gray-500">Email</p>
            <p className="font-medium">{email}</p>
          </div>

          <div>
            <p className="text-sm text-gray-500">Phone Number</p>
            <p className="font-medium">{phoneNumber || "Not provided"}</p>
          </div>
        </div>
      </div>

      {/* saved addresses */}
      <div className="border-2 border-slate-500 rounded-lg p-4 mb-6">
        <h2 className="text-xl font-semibold mb-4">
          Saved Addresses
        </h2>

        <button
          type="button"
          onClick={() => navigate("/addresses")}
          className="text-sky-600 p-2 hover:underline mt-3"
        >
          Edit
        </button>

        <AddressSelector />
      </div>

      {/* security */}
      <div className="border-2 border-slate-500 rounded-lg p-4 mb-6">
        <h2 className="text-xl font-semibold mb-2">
          Security
        </h2>

        <p className="text-gray-600 mb-4">
          Update your account password.
        </p>

        <button
          type="button"
          onClick={() => navigate("/change-password")}
          className="bg-black text-white px-4 py-2 rounded hover:bg-gray-800 transition"
        >
          Change Password
        </button>
      </div>

      {/* chatbot memory */}
      <div className="border-2 border-slate-500 rounded-lg p-4 mb-6">
        <h2 className="text-xl font-semibold mb-2">
          Chatbot Memory
        </h2>

        <p className="text-gray-600 mb-4">
          Reset your Tech Traders AI assistant's memory by deleting
          all your previous chatbot conversations and saved chat history.
        </p>

        {resetMessage && (
          <p
            className={`mb-4 text-sm ${
              resetMessage.includes("successfully")
                ? "text-green-600"
                : "text-red-600"
            }`}
          >
            {resetMessage}
          </p>
        )}

        <button
          type="button"
          onClick={() => setShowResetConfirmation(true)}
          disabled={isResetting}
          className="bg-black text-white px-4 py-2 rounded hover:bg-gray-800 transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isResetting ? "Resetting Memory..." : "Reset Chatbot Memory"}
        </button>
      </div>

      {/* delete account */}
      <div className="border-2 border-red-500 rounded-lg p-4 mb-6">
        <h2 className="text-xl font-semibold text-red-600 mb-2">
          Delete Account
        </h2>

        <p className="text-gray-600 mb-4">
          Permanently delete your Tech Traders account and all associated data.
        </p>

        <button
          type="button"
          onClick={() => navigate("/delete-account")}
          className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700 transition"
        >
          Delete Account
        </button>
      </div>

      {/* reset memory confirmation modal */}
      {showResetConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-memory-title"
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
          >
            <h2
              id="reset-memory-title"
              className="mb-3 text-xl font-semibold text-gray-900"
            >
              Reset Chatbot Memory?
            </h2>

            <p className="mb-6 text-gray-600">
              Are you sure you want to delete your
              chatbots chat history?
            </p>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowResetConfirmation(false)}
                disabled={isResetting}
                className="rounded px-4 py-2 text-gray-700 hover:bg-gray-100 transition"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleResetMemory}
                disabled={isResetting}
                className="rounded bg-red-600 px-4 py-2 text-white hover:bg-red-700 transition disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isResetting ? "Resetting..." : "Yes, reset memory"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Profile;
