"use server";

export const getAllOpenSanctions = async () => {
  const res = await fetch(`${process.env.AML_API_URL}/data/entities`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.NEXT_PUBLIC_API_KEY}`,
    },
  });
  if (!res.ok) {
    throw new Error("Failed to fetch open sanctions data");
  }
  const data = await res.json();
  return data;
};
