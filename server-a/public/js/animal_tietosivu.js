window.onload = () => {
  const animal = JSON.parse(localStorage.getItem('selectedAnimal'));
  if (!animal) {
    window.location.href = 'etusivu.html';
    return;
  }

  const detailDiv = document.getElementById('animal-detail');
  detailDiv.innerHTML = `
    <img src="${animal.kuva_URL}" alt="${animal.nimi}" style="width:200px;height:200px;object-fit:cover;">
    <div>
      <h2>${animal.nimi}</h2>
      <p>Laji: ${animal.tyyppi}</p>
      <p>Ikä: ${animal.ikä}</p>
      <p>Rotu: ${animal.rotu}</p>
      <p>Kuvaus: ${animal.kuvaus}</p>
      <p>Status: ${animal.status}</p>
    </div>
  `;

  // Handle form submission
  const form = document.getElementById('adoption-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(form);
    const data = {
      animal_id: animal.id,
      applicant_name: formData.get('applicant_name'),
      email: formData.get('email'),
      phone: formData.get('phone'),
      message: formData.get('message')
    };

    const response = await fetch(`/animals/${animal.id}/adopt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': 'ManuliOnArokissa'
      },
      body: JSON.stringify(data)
    });

    if (response.ok) {
      window.location.href = 'kiitos.html';
    } else {
      const err = await response.json();
      alert('Error: ' + JSON.stringify(err));
    }
  });
};