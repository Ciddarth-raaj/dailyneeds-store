import HrHelper from "../helper/hr";

/**
 * Opens an employee's Aadhaar copy in a new tab - fetched through the API
 * (with the user's login), never from a public or signed link. The tab is
 * opened at once so a popup blocker does not eat it, then shown the image.
 * Resolves null, or the one sentence saying why it could not be opened.
 */
async function openAadhaarCopy(employeeId) {
  const win = window.open("", "_blank");
  try {
    const res = await HrHelper.getAadhaarCopyFile(employeeId);
    if (!(res instanceof Blob)) {
      if (win) win.close();
      return (res && res.msg) || "The Aadhaar copy could not be opened.";
    }
    const url = URL.createObjectURL(res);
    if (win) {
      win.document.title = "Aadhaar copy";
      win.document.body.style.margin = "0";
      win.document.body.style.background = "#222";
      const img = win.document.createElement("img");
      img.src = url;
      img.alt = "Aadhaar copy";
      img.style.maxWidth = "100%";
      img.style.display = "block";
      img.style.margin = "0 auto";
      win.document.body.appendChild(img);
    } else {
      window.location.href = url;
    }
    // The page keeps what it shows; the URL itself is not needed after that.
    setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
    return null;
  } catch (err) {
    if (win) win.close();
    return "Could not reach the server.";
  }
}

export default openAadhaarCopy;
