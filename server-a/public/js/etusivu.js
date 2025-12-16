let animals = [];
let nytIndex = 0;
const numberOfCards = 6;

async function loadAnimals() {
  const response = await fetch('/animals');
  animals = await response.json();
  showCards();
}

function showCards() {
  const container = document.getElementById('animal-cards');
  const batch = animals.slice(nytIndex, nytIndex + numberOfCards);
  batch.forEach(animal => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <img src="${animal.kuva_URL}" alt="${animal.nimi}" />
      <div class="card-info">
        <h3>${animal.nimi}</h3>
        <p>Laji: ${animal.tyyppi}</p>
        <p>Ikä: ${animal.ikä}</p>
      </div>
    `;
    card.addEventListener('click', () => {
      // Store selected animal in localStorage to pass data
      localStorage.setItem('selectedAnimal', JSON.stringify(animal));
      window.location.href = 'animal_tietosivu.html';
    });
    container.appendChild(card);
  });
  nytIndex += batch.length;
  if (nytIndex >= animals.length) {
    document.getElementById('moreCardsNappi').style.display = 'none';
  }
}

document.getElementById('moreCardsNappi').addEventListener('click', showCards);

window.onload = loadAnimals;